/**
 * Tests for the Smart Wait Estimator: pure logic first, then how it is
 * wired into the queue service (summary, status, and safe fallback).
 */
const {
  MIN_SAMPLES,
  MIN_FACTOR,
  MAX_FACTOR,
  buildRatios,
  computeAdjustment,
  applyAdjustment,
  describeAdjustment,
  NO_ADJUSTMENT,
} = require("../services/waitEstimator");
const { createQueueService } = require("../services/queueService");
const { createFakeDb } = require("./helpers/fakeDb");

const MIN = 60 * 1000;
const T0 = new Date("2026-01-01T12:00:00Z").getTime();

// n back-to-back orders, each nominally `nominal` min and really `actual` min
function backToBack(n, nominal, actual) {
  return Array.from({ length: n }, (_, i) => ({
    joinedAt: new Date(T0),
    finishedAt: new Date(T0 + (i + 1) * actual * MIN),
    nominalMinutes: nominal,
  }));
}

describe("computeAdjustment (pure logic)", () => {
  it("does not adjust with too little history", () => {
    const adj = computeAdjustment(backToBack(MIN_SAMPLES - 1, 10, 20));
    expect(adj.factor).toBe(1);
    expect(adj.confidence).toBe("none");
    expect(adj.sampleCount).toBe(MIN_SAMPLES - 1);
  });

  it("learns that the truck is slower than the menu says", () => {
    const adj = computeAdjustment(backToBack(20, 10, 15)); // 1.5x
    expect(adj.factor).toBe(1.5);
    expect(adj.confidence).toBe("high");
  });

  it("learns that the truck is faster than the menu says", () => {
    const adj = computeAdjustment(backToBack(20, 10, 7)); // 0.7x
    expect(adj.factor).toBe(0.7);
  });

  it("moves only part of the way toward the data when samples are few", () => {
    const adj = computeAdjustment(backToBack(10, 10, 20)); // true ratio 2.0, weight 10/20
    expect(adj.factor).toBe(1.5);
    expect(adj.confidence).toBe("medium");
  });

  it("is not thrown off by one outlier (median, not average)", () => {
    const samples = backToBack(20, 10, 10);
    samples[10].finishedAt = new Date(samples[10].finishedAt.getTime() + 500 * MIN);
    expect(computeAdjustment(samples).factor).toBe(1);
  });

  it("never goes outside the allowed range", () => {
    expect(computeAdjustment(backToBack(30, 10, 100)).factor).toBe(MAX_FACTOR);
    expect(computeAdjustment(backToBack(30, 10, 1)).factor).toBe(MIN_FACTOR);
  });

  it("does not count idle time between orders against the truck", () => {
    // Each customer arrives 60 min after the last order finished and is served 10 min later.
    const samples = Array.from({ length: 10 }, (_, i) => {
      const arrive = T0 + i * 70 * MIN;
      return {
        joinedAt: new Date(arrive),
        finishedAt: new Date(arrive + 10 * MIN),
        nominalMinutes: 10,
      };
    });
    expect(buildRatios(samples)).toEqual(Array(10).fill(1));
  });

  it("skips orders with no nominal time or no elapsed time", () => {
    const samples = [
      { joinedAt: new Date(T0), finishedAt: new Date(T0), nominalMinutes: 10 },
      { joinedAt: new Date(T0), finishedAt: new Date(T0 + MIN), nominalMinutes: 0 },
    ];
    expect(buildRatios(samples)).toEqual([]);
  });
});

describe("applyAdjustment / describeAdjustment", () => {
  it("scales and rounds, and keeps zero at zero", () => {
    expect(applyAdjustment(10, { factor: 1.5 })).toBe(15);
    expect(applyAdjustment(7, { factor: 0.5 })).toBe(4);
    expect(applyAdjustment(0, { factor: 2 })).toBe(0);
    expect(applyAdjustment(10)).toBe(10);
  });

  it("explains the estimate in plain words", () => {
    expect(describeAdjustment(NO_ADJUSTMENT)).toMatch(/menu prep times/);
    expect(describeAdjustment({ factor: 1.4, sampleCount: 12, confidence: "medium" })).toMatch(/slower/);
    expect(describeAdjustment({ factor: 0.7, sampleCount: 12, confidence: "medium" })).toMatch(/faster/);
    expect(describeAdjustment({ factor: 1.02, sampleCount: 12, confidence: "medium" })).toMatch(/on pace/i);
  });
});

describe("Smart estimate inside the queue service", () => {
  // Taco x2 = 10 nominal minutes per order (fake menu: Taco = 5 min)
  const order = (userId) => ({ userId, items: [{ menuItemId: 1, quantity: 2 }] });

  // Fill the fake DB with `count` served orders that each really took `actual` minutes.
  function seedServed(db, count, actual) {
    for (let i = 0; i < count; i++) {
      const order_id = 100 + i;
      db.state.orders.push({ order_id, user_id: `old-${i}`, notes: "" });
      db.state.orderItems.push({
        order_id,
        menu_item_id: 1,
        item_name: "Taco",
        quantity: 2,
        unit_price: "4.00",
        prep_minutes: 5,
      });
      db.state.entries.push({
        entry_id: 100 + i,
        queue_id: 1,
        order_id,
        priority: "normal",
        status: "served",
        joined_at: new Date(T0),
        finished_at: new Date(T0 + (i + 1) * actual * MIN),
        near_notified: 1,
      });
    }
  }

  let db;
  let queue;

  beforeEach(() => {
    db = createFakeDb();
    queue = createQueueService({ db });
  });

  it("uses plain menu times when there is no history", async () => {
    await queue.joinQueue(order("a"));
    expect(await queue.getSummary()).toEqual({
      count: 1,
      estimatedWaitMinutes: 10,
      baseWaitMinutes: 10,
      estimateConfidence: "none",
      estimateNote: "Based on menu prep times.",
    });
  });

  it("raises the estimate when past orders ran slower than the menu", async () => {
    seedServed(db, 20, 15); // 1.5x
    await queue.joinQueue(order("a")); // 10 nominal
    await queue.joinQueue(order("b")); // 10 nominal

    const summary = await queue.getSummary();
    expect(summary.baseWaitMinutes).toBe(20);
    expect(summary.estimatedWaitMinutes).toBe(30);
    expect(summary.estimateConfidence).toBe("high");

    const second = await queue.getStatus("b"); // waits for "a" only
    expect(second.baseWaitMinutes).toBe(10);
    expect(second.estimatedWaitMinutes).toBe(15);
    expect(second.estimateNote).toMatch(/slower/);
  });

  it("lowers the estimate when past orders ran faster", async () => {
    seedServed(db, 20, 7); // 0.7x
    await queue.joinQueue(order("a"));
    expect((await queue.getSummary()).estimatedWaitMinutes).toBe(7);
  });

  it("the first person in line still waits 0 minutes", async () => {
    seedServed(db, 20, 15);
    const joined = await queue.joinQueue(order("a"));
    expect(joined.estimatedWaitMinutes).toBe(0);
  });

  it("falls back to menu times if the history query fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    await queue.joinQueue(order("a"));
    db.failOn = /qe\.status = 'served' AND qe\.finished_at IS NOT NULL/;

    const summary = await queue.getSummary();
    expect(summary.estimatedWaitMinutes).toBe(10);
    expect(summary.estimateConfidence).toBe("none");
    console.error.mockRestore();
  });
});