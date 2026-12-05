const db = require("../config/db");

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function validateDate(value) {
  if (value === undefined || value === "") return "";

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1000-01-01"
  ) {
    badRequest("Dates must use YYYY-MM-DD.");
  }

  const parsed = new Date(`${value}T00:00:00Z`);

  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    badRequest("Invalid date.");
  }

  return value;
}

async function getReportData(filters = {}) {
  const startDate = validateDate(filters.startDate);
  const endDate = validateDate(filters.endDate);
  const status = filters.status || "";

  if (startDate && endDate && startDate > endDate) {
    badRequest("Start date must be on or before end date.");
  }

  if (status && !["waiting", "served", "canceled"].includes(status)) {
    badRequest("Invalid queue status.");
  }

  const conditions = [];
  const params = [];

  if (startDate) {
    conditions.push("qe.joined_at >= ?");
    params.push(startDate);
  }

  if (endDate) {
    conditions.push("qe.joined_at < DATE_ADD(?, INTERVAL 1 DAY)");
    params.push(endDate);
  }

  if (status) {
    conditions.push("qe.status = ?");
    params.push(status);
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const [rows] = await db.execute(
    `SELECT
       qe.entry_id AS entryId,
       c.user_id AS userId,
       p.first_name AS firstName,
       p.last_name AS lastName,
       c.email,
       s.service_id AS serviceId,
       s.name AS serviceName,
       s.description AS serviceDescription,
       s.expected_duration AS expectedDuration,
       qe.queue_id AS queueId,
       q.status AS queueStatus,
       qe.joined_at AS joinedAt,
       qe.finished_at AS finishedAt,
       qe.status,
       CASE
         WHEN qe.status = 'served'
           AND qe.finished_at >= qe.joined_at
         THEN TIMESTAMPDIFF(SECOND, qe.joined_at, qe.finished_at) / 60.0
         ELSE NULL
       END AS waitMinutes
     FROM QueueEntry qe
     JOIN CustomerOrder co ON co.order_id = qe.order_id
     JOIN UserCredentials c ON c.user_id = co.user_id
     LEFT JOIN UserProfile p ON p.user_id = c.user_id
     JOIN \`Queue\` q ON q.queue_id = qe.queue_id
     JOIN Service s ON s.service_id = q.service_id
     ${where}
     ORDER BY qe.joined_at DESC, qe.entry_id DESC`,
    params
  );

  const records = rows.map((row) => ({
    ...row,
    waitMinutes:
      row.waitMinutes === null ? null : Number(row.waitMinutes),
  }));

  const served = records.filter((row) => row.status === "served");
  const waits = served
    .filter((row) => row.waitMinutes !== null)
    .map((row) => row.waitMinutes);

  return {
    generatedAt: new Date().toISOString(),
    filters: { startDate, endDate, status },
    records,
    stats: {
      totalEntries: records.length,
      totalCustomers: new Set(records.map((row) => row.userId)).size,
      servedEntries: served.length,
      customersServed: new Set(served.map((row) => row.userId)).size,
      waitingEntries: records.filter((row) => row.status === "waiting").length,
      canceledEntries: records.filter((row) => row.status === "canceled").length,
      averageWaitMinutes: waits.length
        ? Math.round(
            (waits.reduce((sum, wait) => sum + wait, 0) / waits.length) * 100
          ) / 100
        : null,
    },
  };
}

module.exports = { getReportData };