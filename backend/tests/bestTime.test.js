const {
  computeBestTimes,
  MIN_BUCKET_SAMPLES,
  MIN_TOTAL_SAMPLES,
} = require("../services/bestTime");

// Build one served entry, joined at a LOCAL date/hour and served `wait` minutes later.
// Local-time constructors keep the tests passing no matter what timezone the machine is in.
function entry(year, month, day, hour, waitMinutes) {
  const joinedAt = new Date(year, month, day, hour, 0, 0);
  const servedAt = new Date(joinedAt.getTime() + waitMinutes * 60 * 1000);
  return { joinedAt, servedAt };
}

// `count` entries on the same weekday + hour, one week apart (December 2026).
// startDay: 1 = Tuesday, 3 = Thursday, 4 = Friday, 7 = Monday, 2 = Wednesday
function slot(startDay, hour, wait, count) {
  return Array.from({ length: count }, (_, i) => entry(2026, 11, startDay + 7 * i, hour, wait));
}

describe("computeBestTimes", () => {
  test("returns available:false when there is too little history", () => {
    const served = slot(1, 14, 5, MIN_TOTAL_SAMPLES - 1);
    const result = computeBestTimes(served);

    expect(result.available).toBe(false);
    expect(result.suggestions).toEqual([]);
  });

  test("returns available:false for empty history", () => {
    expect(computeBestTimes([]).available).toBe(false);
  });

  test("ignores buckets with fewer than the minimum samples", () => {
    const served = [
      ...slot(1, 14, 5, 7), // Tuesday 2 PM, 5 min
      ...slot(4, 12, 20, 7), // Friday 12 PM, 20 min
      ...slot(2, 9, 1, MIN_BUCKET_SAMPLES - 1), // Wednesday 9 AM, too few samples
    ];
    const result = computeBestTimes(served);

    expect(result.available).toBe(true);
    expect(result.suggestions.map((s) => s.label)).not.toContain("Wednesday around 9 AM");
    expect(result.suggestions[0].label).toBe("Tuesday around 2 PM");
  });

  test("sorts suggestions by lowest median wait", () => {
    const served = [
      ...slot(1, 14, 5, 5), // Tuesday 2 PM
      ...slot(4, 12, 12, 5), // Friday 12 PM
      ...slot(7, 17, 20, 5), // Monday 5 PM
      ...slot(3, 8, 30, 5), // Thursday 8 AM
    ];
    const result = computeBestTimes(served);
    const waits = result.suggestions.map((s) => s.medianWaitMinutes);

    expect(waits).toEqual([5, 12, 20]);
  });

  test("respects topN", () => {
    const served = [
      ...slot(1, 14, 5, 5),
      ...slot(4, 12, 12, 5),
      ...slot(7, 17, 20, 5),
    ];
    expect(computeBestTimes(served, new Date(), 2).suggestions).toHaveLength(2);
  });

  test("uses the median so one outlier does not skew a slot", () => {
    const served = [
      ...[5, 5, 5, 5, 100].map((w, i) => entry(2026, 11, 1 + 7 * i, 14, w)), // Tuesday 2 PM
      ...slot(4, 10, 15, 10), // filler so total >= minimum
    ];
    const result = computeBestTimes(served);
    const tuesday = result.suggestions.find((s) => s.label === "Tuesday around 2 PM");

    expect(tuesday.medianWaitMinutes).toBe(5);
  });

  test("skips negative and invalid waits", () => {
    const valid = slot(1, 14, 5, MIN_TOTAL_SAMPLES - 1);
    const bad = [
      { joinedAt: new Date(2026, 11, 1, 14), servedAt: new Date(2026, 11, 1, 13) }, // served before joined
      { joinedAt: "not a date", servedAt: new Date() },
      { joinedAt: new Date(), servedAt: undefined },
    ];
    // 14 valid + 3 invalid: invalid ones must not push us over the minimum
    const result = computeBestTimes([...valid, ...bad]);

    expect(result.available).toBe(false);
  });

  test("reports the current wait when 'now' falls in a known slot", () => {
    const served = slot(1, 14, 5, 15);
    const tuesdayAt230 = new Date(2026, 11, 15, 14, 30); // a Tuesday, 2:30 PM
    const result = computeBestTimes(served, tuesdayAt230);

    expect(result.currentWaitMinutes).toBe(5);
  });

  test("currentWaitMinutes is null when 'now' has no data", () => {
    const served = slot(1, 14, 5, 15);
    const fridayMorning = new Date(2026, 11, 4, 9, 0);
    const result = computeBestTimes(served, fridayMorning);

    expect(result.currentWaitMinutes).toBeNull();
  });

  test("message names the best slot", () => {
    const served = [...slot(1, 14, 5, 8), ...slot(4, 12, 20, 8)];
    const result = computeBestTimes(served);

    expect(result.message).toContain("Tuesday around 2 PM");
    expect(result.message).toContain("5 min");
  });
});