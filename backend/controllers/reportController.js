const PDFDocument = require("pdfkit");

const { getReportData } = require("../services/reportService");

async function getReport(req, res) {
  const report = await getReportData(req.query);
  res.status(200).json(report);
}

async function downloadReport(req, res) {
  const report = await getReportData(req.query);
  const { filters, records, stats } = report;

  const doc = new PDFDocument({ size: "A4", margin: 40 });

  doc.on("error", (error) => res.destroy(error));

  res.attachment("queuesmart-report.pdf");
  res.set("Cache-Control", "no-store");
  doc.pipe(res);

  function formatDate(value) {
    return value
      ? new Date(value).toISOString().replace("T", " ").slice(0, 19) + " UTC"
      : "-";
  }

  function writeBlock(text) {
    doc.fontSize(10);

    if (
      doc.y + doc.heightOfString(text) >
      doc.page.height - doc.page.margins.bottom
    ) {
      doc.addPage();
    }

    doc.text(text).moveDown();
  }

  doc.fontSize(20).text("QueueSmart Report").moveDown();

  writeBlock(
    `Generated: ${formatDate(report.generatedAt)}\n` +
    `Joined date: ${filters.startDate || "Any"} to ${filters.endDate || "Any"}\n` +
    `Status: ${filters.status || "All"}`
  );

  doc.fontSize(14).text("Queue Usage Statistics").moveDown(0.5);

  writeBlock(
    `Total queue entries: ${stats.totalEntries}\n` +
    `Distinct customers: ${stats.totalCustomers}\n` +
    `Served entries: ${stats.servedEntries}\n` +
    `Distinct customers served: ${stats.customersServed}\n` +
    `Waiting entries: ${stats.waitingEntries}\n` +
    `Canceled entries: ${stats.canceledEntries}\n` +
    `Average wait: ${
      stats.averageWaitMinutes === null
        ? "N/A"
        : `${stats.averageWaitMinutes.toFixed(2)} minutes`
    }\nAverage wait includes served entries only.`
  );

  doc.fontSize(14).text("Service Details").moveDown(0.5);

  const services = new Map();

  for (const row of records) {
    services.set(`${row.serviceId}:${row.queueId}`, row);
  }

  if (services.size === 0) {
    writeBlock("No services with queue entries matching these filters.");
  }

  for (const row of services.values()) {
    writeBlock(
      `${row.serviceName} (Service #${row.serviceId})\n` +
      `${row.serviceDescription || "No description"}\n` +
      `Expected duration: ${row.expectedDuration} minutes\n` +
      `Queue #${row.queueId} | Current queue status: ${row.queueStatus}`
    );
  }

  doc.fontSize(14).text("Customer Queue Participation").moveDown(0.5);

  if (records.length === 0) {
    writeBlock("No queue entries match these filters.");
  }

  for (const row of records) {
    const name = [row.firstName, row.lastName].filter(Boolean).join(" ");

    writeBlock(
      `Entry #${row.entryId} | ${name || row.email}\n` +
      `Email: ${row.email}\n` +
      `Service: ${row.serviceName} | Queue #${row.queueId}\n` +
      `Joined: ${formatDate(row.joinedAt)}\n` +
      `Finished: ${formatDate(row.finishedAt)}\n` +
      `Status: ${row.status} | Wait: ${
        row.waitMinutes === null
          ? "N/A"
          : `${row.waitMinutes.toFixed(2)} minutes`
      }`
    );
  }

  doc.end();
}

module.exports = { getReport, downloadReport };