/**
 * Smart Wait Estimator
 *
 * The menu lists a nominal prep time for each item, but a real truck is
 * sometimes faster and sometimes slower than that (rush hour, new cook,
 * simple orders...). This module learns from the orders that were really
 * served and scales the nominal estimate by how the truck has actually
 * been performing.
 *
 *   calibrated wait = nominal wait x adjustment factor
 *
 * How the factor is learned (simple rules, no machine learning):
 *   1. For every recently served order, work out how long the truck really
 *      spent on it: from the moment it could start (the later of "customer
 *      joined" and "previous order finished") to the moment it was served.
 *   2. Compare that with the order's nominal prep time (actual / nominal).
 *   3. Take the MEDIAN of those ratios, so one weird order (a forgotten
 *      ticket, an admin who served three people at once) cannot skew it.
 *   4. Shrink the result toward 1.0 when there are few samples, and refuse
 *      to adjust at all below MIN_SAMPLES. Clamp the final factor so the
 *      estimate can never become absurd.
 *
 * Everything here is a pure function so it can be unit tested without a
 * database. queueService.js loads the history and calls these functions.
 */

const MIN_SAMPLES = 5; // below this we trust the menu times as they are
const FULL_CONFIDENCE_SAMPLES = 20; // at this many samples the factor is used in full
const MIN_FACTOR = 0.5; // never promise less than half the nominal time
const MAX_FACTOR = 2; // never predict more than double the nominal time
const SAMPLE_RATIO_MIN = 0.25; // ignore wild single-order ratios by clamping them
const SAMPLE_RATIO_MAX = 4;
const MS_PER_MINUTE = 60 * 1000;

const NO_ADJUSTMENT = Object.freeze({
  factor: 1,
  sampleCount: 0,
  confidence: "none",
});

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Turn served orders into actual/nominal ratios.
 * @param {Array<{joinedAt: Date|string, finishedAt: Date|string, nominalMinutes: number}>} served
 * @returns {number[]}
 */
function buildRatios(served) {
  const ordered = served
    .map((s) => ({
      joinedAt: new Date(s.joinedAt).getTime(),
      finishedAt: new Date(s.finishedAt).getTime(),
      nominalMinutes: s.nominalMinutes,
    }))
    .filter((s) => Number.isFinite(s.joinedAt) && Number.isFinite(s.finishedAt))
    .sort((a, b) => a.finishedAt - b.finishedAt);

  const ratios = [];
  let previousFinish = null;

  for (const s of ordered) {
    // The truck could not start this order before it arrived, nor before
    // the previous one was done.
    const start = previousFinish === null ? s.joinedAt : Math.max(s.joinedAt, previousFinish);
    previousFinish = s.finishedAt;

    const actualMinutes = (s.finishedAt - start) / MS_PER_MINUTE;
    if (!(s.nominalMinutes > 0) || actualMinutes <= 0) continue;

    ratios.push(clamp(actualMinutes / s.nominalMinutes, SAMPLE_RATIO_MIN, SAMPLE_RATIO_MAX));
  }
  return ratios;
}

function confidenceLabel(sampleCount) {
  if (sampleCount >= FULL_CONFIDENCE_SAMPLES) return "high";
  if (sampleCount >= MIN_SAMPLES * 2) return "medium";
  return "low";
}

/**
 * Work out how much faster or slower than the menu times the truck really is.
 * @returns {{factor: number, sampleCount: number, confidence: "none"|"low"|"medium"|"high"}}
 */
function computeAdjustment(served) {
  const ratios = buildRatios(served);
  if (ratios.length < MIN_SAMPLES) {
    return { ...NO_ADJUSTMENT, sampleCount: ratios.length };
  }

  // Blend toward 1.0 until we have plenty of data.
  const weight = Math.min(1, ratios.length / FULL_CONFIDENCE_SAMPLES);
  const raw = 1 + (median(ratios) - 1) * weight;
  const factor = Math.round(clamp(raw, MIN_FACTOR, MAX_FACTOR) * 100) / 100;

  return { factor, sampleCount: ratios.length, confidence: confidenceLabel(ratios.length) };
}

/** Apply the factor to a nominal wait. A real wait is never negative; 0 stays 0. */
function applyAdjustment(nominalMinutes, adjustment = NO_ADJUSTMENT) {
  if (nominalMinutes <= 0) return 0;
  return Math.max(1, Math.round(nominalMinutes * adjustment.factor));
}

/** A short, user-friendly explanation to show next to the estimate. */
function describeAdjustment(adjustment = NO_ADJUSTMENT) {
  if (adjustment.confidence === "none") return "Based on menu prep times.";
  const n = adjustment.sampleCount;
  if (adjustment.factor <= 0.9) return `Running faster than usual today. Based on ${n} recent orders.`;
  if (adjustment.factor >= 1.1) return `Running slower than usual today. Based on ${n} recent orders.`;
  return `On pace with menu times. Based on ${n} recent orders.`;
}

module.exports = {
  MIN_SAMPLES,
  FULL_CONFIDENCE_SAMPLES,
  MIN_FACTOR,
  MAX_FACTOR,
  NO_ADJUSTMENT,
  buildRatios,
  computeAdjustment,
  applyAdjustment,
  describeAdjustment,
};