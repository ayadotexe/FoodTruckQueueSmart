/**
 * Demo seed for the Best Time to Join feature.
 *
 * Inserts ~4 weeks of fake served orders (Mon-Sat, 11 AM-7 PM) with
 * realistic waits: lunch rush is slow, mid-afternoon is fast, Fri/Sat are busier.
 * Every fake order has notes = 'SEED-DEMO' so it can be removed in one command.
 *
 * Run from the backend folder:
 *   node scripts/seedBestTime.js           add the demo data
 *   node scripts/seedBestTime.js --clear   remove it again
 */
try { require("dotenv").config(); } catch {}
const db = require("../config/db");

const SEED_NOTE = "SEED-DEMO";
const SEED_USER_ID = "00000000-0000-4000-8000-000000005eed"; // 36 chars
const SEED_EMAIL = "seed-demo@queuesmart.test";
const DAYS_BACK = 28;

// typical wait (minutes) by hour of day, and a busyness multiplier by weekday
const HOUR_WAIT = { 11: 8, 12: 22, 13: 20, 14: 9, 15: 5, 16: 6, 17: 11, 18: 16, 19: 10 };
const DAY_FACTOR = { 1: 1.0, 2: 0.85, 3: 0.9, 4: 1.0, 5: 1.25, 6: 1.3 }; // Sunday skipped

// small seeded random generator so every run produces the same data
function makeRng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function clear() {
  const p = [SEED_NOTE];
  await db.query(
    `DELETE h FROM QueueHistory h
     JOIN QueueEntry qe ON h.entry_id = qe.entry_id
     JOIN CustomerOrder co ON qe.order_id = co.order_id
     WHERE co.notes = ?`, p);
  await db.query(
    `DELETE qe FROM QueueEntry qe
     JOIN CustomerOrder co ON qe.order_id = co.order_id
     WHERE co.notes = ?`, p);
  await db.query("DELETE FROM CustomerOrder WHERE notes = ?", p);
  await db.query("DELETE FROM UserCredentials WHERE user_id = ?", [SEED_USER_ID]);
  console.log("Removed all seeded demo data.");
}

async function seed() {
  const [[existing]] = await db.query(
    "SELECT COUNT(*) AS n FROM CustomerOrder WHERE notes = ?", [SEED_NOTE]);
  if (existing.n > 0) {
    console.log(`Already seeded (${existing.n} orders). Run with --clear first to redo it.`);
    return;
  }

  const [queues] = await db.query("SELECT queue_id FROM Queue ORDER BY queue_id LIMIT 1");
  if (queues.length === 0) throw new Error("No row in Queue. Run seed.sql first.");
  const queueId = queues[0].queue_id;

  // fake customer: cannot log in (dummy hash/salt)
  await db.execute(
    `INSERT IGNORE INTO UserCredentials (user_id, email, password_hash, password_salt, role)
     VALUES (?, ?, ?, ?, 'user')`,
    [SEED_USER_ID, SEED_EMAIL, "0".repeat(128), "0".repeat(32)]);

  const rng = makeRng(2026);
  const now = new Date();
  let count = 0;

  for (let daysAgo = 1; daysAgo <= DAYS_BACK; daysAgo++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    const dow = day.getDay();
    if (dow === 0) continue;

    for (const hourKey of Object.keys(HOUR_WAIT)) {
      const hour = Number(hourKey);
      // local-time constructor, so the hour lines up with getHours() in bestTime.js
      const joined = new Date(day.getFullYear(), day.getMonth(), day.getDate(),
        hour, Math.floor(rng() * 60), Math.floor(rng() * 60));

      let wait = HOUR_WAIT[hour] * DAY_FACTOR[dow] * (0.85 + rng() * 0.3);
      if (rng() < 0.04) wait += 25; // occasional outlier, to show why we use the median
      wait = Math.max(2, wait);
      const served = new Date(joined.getTime() + Math.round(wait * 60 * 1000));

      const [order] = await db.execute(
        "INSERT INTO CustomerOrder (user_id, notes, created_at) VALUES (?, ?, ?)",
        [SEED_USER_ID, SEED_NOTE, joined]);

      const [entry] = await db.execute(
        `INSERT INTO QueueEntry
           (queue_id, order_id, position, priority, joined_at, status, finished_at)
         VALUES (?, ?, 1, 'normal', ?, 'served', ?)`,
        [queueId, order.insertId, joined, served]);

      await db.execute(
        `INSERT INTO QueueHistory (entry_id, event, position, created_at)
         VALUES (?, 'JOINED', 1, ?), (?, 'SERVED', NULL, ?)`,
        [entry.insertId, joined, entry.insertId, served]);

      count++;
    }
    console.log(`Seeded ${day.toDateString()}`);
  }
  console.log(`Done. Inserted ${count} served orders.`);
}

(async () => {
  try {
    if (process.argv.includes("--clear")) await clear();
    else await seed();
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    if (typeof db.end === "function") await db.end().catch(() => {});
  }
})();