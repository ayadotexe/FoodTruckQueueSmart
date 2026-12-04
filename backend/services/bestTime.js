const MIN_BUCKET_SAMPLES = 3;
const MIN_TOTAL_SAMPLES = 15;
const MS_PER_MINUTE = 60 * 1000;
const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function formatHour(h) {
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

/**
 * @param {Array<{joinedAt: Date|string, servedAt: Date|string}>} served
 * @param {Date} now
 */
function computeBestTimes(served, now = new Date(), topN = 3) {
  const buckets = new Map(); // "day-hour" -> wait minutes[]
  let total = 0;

  for (const s of served) {
    const joined = new Date(s.joinedAt);
    const done = new Date(s.servedAt);
    const wait = (done - joined) / MS_PER_MINUTE;
    if (!Number.isFinite(wait) || wait < 0) continue;

    const key = `${joined.getDay()}-${joined.getHours()}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(wait);
    total++;
  }

  if (total < MIN_TOTAL_SAMPLES) {
    return { available: false, reason: "Not enough history yet.", suggestions: [] };
  }

  const slots = [];
  for (const [key, waits] of buckets) {
    if (waits.length < MIN_BUCKET_SAMPLES) continue;
    const [day, hour] = key.split("-").map(Number);
    slots.push({
      day, hour,
      label: `${DAYS[day]} around ${formatHour(hour)}`,
      medianWaitMinutes: Math.round(median(waits)),
      sampleCount: waits.length,
    });
  }
  slots.sort((a, b) => a.medianWaitMinutes - b.medianWaitMinutes);

  const current = slots.find((s) => s.day === now.getDay() && s.hour === now.getHours());
  const suggestions = slots.slice(0, topN);
  const best = suggestions[0];

  return {
    available: suggestions.length > 0,
    suggestions,
    currentWaitMinutes: current ? current.medianWaitMinutes : null,
    message: best
      ? `Shortest waits are usually ${best.label} (about ${best.medianWaitMinutes} min).`
      : "Not enough history yet.",
  };
}

module.exports = { computeBestTimes, MIN_BUCKET_SAMPLES, MIN_TOTAL_SAMPLES };