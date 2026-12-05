import { useState } from "react";
import { Link } from "react-router-dom";
import "./viewReports.css";

const ADMIN_HEADERS = { "x-user-role": "admin" };

function formatDate(value) {
  return value
    ? new Date(value).toISOString().replace("T", " ").slice(0, 19) + " UTC"
    : "-";
}

function ViewReports() {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generateReport(event) {
    event.preventDefault();

    const params = new URLSearchParams(
      new FormData(event.currentTarget)
    );

    setBusy(true);
    setError("");
    setReport(null);

    try {
      const response = await fetch(`/api/reports?${params}`, {
        headers: ADMIN_HEADERS,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not generate report.");
      }

      setReport(data);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function downloadPdf() {
    setBusy(true);
    setError("");

    try {
      const params = new URLSearchParams(report.filters);
      const response = await fetch(`/api/reports/pdf?${params}`, {
        headers: ADMIN_HEADERS,
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Could not download PDF.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "queuesmart-report.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="reports-page">
      <Link to="/admin-dash">← Back to dashboard</Link>
      <h1>Reports</h1>

      <p>
        Leave the filters empty for a full overview.
        Date filters apply to when customers joined.
      </p>

      <form onSubmit={generateReport}>
        <fieldset disabled={busy} className="reports-filters">
          <label>
            Start date
            <input type="date" name="startDate" />
          </label>

          <label>
            End date
            <input type="date" name="endDate" />
          </label>

          <label>
            Status
            <select name="status" defaultValue="">
              <option value="">All</option>
              <option value="waiting">Waiting</option>
              <option value="served">Served</option>
              <option value="canceled">Canceled</option>
            </select>
          </label>

          <button type="submit">Generate report</button>
          <button type="reset">Clear filters</button>
        </fieldset>
      </form>

      {busy && <p role="status">Working...</p>}
      {error && <p className="reports-error" role="alert">{error}</p>}

      {report && (
        <section>
          <h2>Generated report</h2>
          <p>
            Joined date: {report.filters.startDate || "Any"} to{" "}
            {report.filters.endDate || "Any"} | Status:{" "}
            {report.filters.status || "All"}
          </p>

          <button onClick={downloadPdf} disabled={busy}>
            Download PDF
          </button>

          <h2>Queue usage statistics</h2>
          <ul>
            <li>Total entries: {report.stats.totalEntries}</li>
            <li>Distinct customers: {report.stats.totalCustomers}</li>
            <li>Served entries: {report.stats.servedEntries}</li>
            <li>Distinct customers served: {report.stats.customersServed}</li>
            <li>Waiting entries: {report.stats.waitingEntries}</li>
            <li>Canceled entries: {report.stats.canceledEntries}</li>
            <li>
              Average wait:{" "}
              {report.stats.averageWaitMinutes === null
                ? "N/A"
                : `${report.stats.averageWaitMinutes.toFixed(2)} minutes`}
            </li>
          </ul>

          <h2>Customer participation and service activity</h2>
          <p>Average wait includes served entries only. Times are in UTC.</p>

          {report.records.length === 0 ? (
            <p>No queue entries match these filters.</p>
          ) : (
            <div className="reports-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Entry</th>
                    <th>Customer</th>
                    <th>Service</th>
                    <th>Queue</th>
                    <th>Joined</th>
                    <th>Finished</th>
                    <th>Status</th>
                    <th>Wait (min)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.records.map((row) => (
                    <tr key={row.entryId}>
                      <td>{row.entryId}</td>
                      <td>
                        {[row.firstName, row.lastName]
                          .filter(Boolean).join(" ") || "No profile name"}
                        <small>{row.email}</small>
                      </td>
                      <td>
                        {row.serviceName}
                        <small>{row.serviceDescription}</small>
                        <small>
                          Expected duration: {row.expectedDuration} min
                        </small>
                      </td>
                      <td>
                        #{row.queueId}
                        <small>Currently {row.queueStatus}</small>
                      </td>
                      <td>{formatDate(row.joinedAt)}</td>
                      <td>{formatDate(row.finishedAt)}</td>
                      <td>{row.status}</td>
                      <td>
                        {row.waitMinutes === null
                          ? "-"
                          : row.waitMinutes.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default ViewReports;