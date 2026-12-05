jest.mock("../config/db", () => ({
  execute: jest.fn(),
}));

const request = require("supertest");
const db = require("../config/db");
const app = require("../app");

const ADMIN = { "x-user-role": "admin" };

const entry = {
  entryId: 1,
  userId: "customer-a",
  firstName: "Test",
  lastName: "Customer",
  email: "test@example.com",
  serviceId: 1,
  serviceName: "Food Order",
  serviceDescription: "Standard food truck order",
  expectedDuration: 10,
  queueId: 1,
  queueStatus: "open",
  joinedAt: "2026-12-01T10:00:00.000Z",
  finishedAt: "2026-12-01T10:10:00.000Z",
  status: "served",
  waitMinutes: "10.00",
};

const rows = [
  entry,
  {
    ...entry,
    entryId: 2,
    finishedAt: "2026-12-01T10:20:00.000Z",
    waitMinutes: "20.00",
  },
  {
    ...entry,
    entryId: 3,
    userId: "customer-b",
    status: "canceled",
    waitMinutes: null,
  },
  {
    ...entry,
    entryId: 4,
    userId: "customer-c",
    status: "waiting",
    finishedAt: null,
    waitMinutes: null,
  },
];

beforeEach(() => {
  db.execute.mockReset();
  db.execute.mockResolvedValue([rows]);
});

describe("Reporting API", () => {
  it.each(["/api/reports", "/api/reports/pdf"])(
    "rejects missing or non-admin role headers at %s",
    async (path) => {
      await request(app).get(path).expect(403);

      await request(app)
        .get(path)
        .set("x-user-role", "user")
        .expect(403);

      expect(db.execute).not.toHaveBeenCalled();
    }
  );

  it("counts visits separately from customers and averages served waits", async () => {
    const response = await request(app)
      .get("/api/reports")
      .set(ADMIN)
      .expect(200);

    expect(response.body.records).toHaveLength(4);
    expect(response.body.records[0].waitMinutes).toBe(10);

    expect(response.body.stats).toEqual({
      totalEntries: 4,
      totalCustomers: 3,
      servedEntries: 2,
      customersServed: 1,
      waitingEntries: 1,
      canceledEntries: 1,
      averageWaitMinutes: 15,
    });

    expect(response.body.filters).toEqual({
      startDate: "",
      endDate: "",
      status: "",
    });

    expect(db.execute.mock.calls[0][1]).toEqual([]);
  });

  it("returns zero counts and no average for an empty report", async () => {
    db.execute.mockResolvedValueOnce([[]]);

    const response = await request(app)
      .get("/api/reports")
      .set(ADMIN)
      .expect(200);

    expect(response.body.records).toEqual([]);
    expect(response.body.stats).toEqual({
      totalEntries: 0,
      totalCustomers: 0,
      servedEntries: 0,
      customersServed: 0,
      waitingEntries: 0,
      canceledEntries: 0,
      averageWaitMinutes: null,
    });
  });

  it("excludes served entries with missing wait data from the average", async () => {
    db.execute.mockResolvedValueOnce([
      [entry, { ...entry, entryId: 2, finishedAt: null, waitMinutes: null }],
    ]);

    const response = await request(app)
      .get("/api/reports")
      .set(ADMIN)
      .expect(200);

    expect(response.body.stats.servedEntries).toBe(2);
    expect(response.body.stats.averageWaitMinutes).toBe(10);
  });

  it("passes date and status filters as SQL parameters", async () => {
    await request(app)
      .get("/api/reports")
      .set(ADMIN)
      .query({
        startDate: "2026-12-01",
        endDate: "2026-12-04",
        status: "served",
      })
      .expect(200);

    const [sql, params] = db.execute.mock.calls[0];

    expect(params).toEqual(["2026-12-01", "2026-12-04", "served"]);
    expect(sql).toContain("qe.joined_at >= ?");
    expect(sql).toContain("qe.joined_at < DATE_ADD(?, INTERVAL 1 DAY)");
    expect(sql).toContain("qe.status = ?");
  });

  it.each([
    { startDate: "invalid" },
    { startDate: "2026-02-30" },
    { endDate: "2026-13-01" },
    { startDate: "2026-12-05", endDate: "2026-12-04" },
    { status: "unknown" },
  ])("rejects invalid filters: %j", async (filters) => {
    const response = await request(app)
      .get("/api/reports")
      .set(ADMIN)
      .query(filters)
      .expect(400);

    expect(response.body.error).toEqual(expect.any(String));
    expect(db.execute).not.toHaveBeenCalled();
  });

  it.each(["/api/reports", "/api/reports/pdf"])(
    "handles database failures at %s",
    async (path) => {
      db.execute.mockRejectedValueOnce(new Error("Database details"));

      const response = await request(app)
        .get(path)
        .set(ADMIN)
        .expect(500);

      expect(response.body).toEqual({ error: "Server error." });
    }
  );

  it.each([
    ["populated", rows],
    ["empty", []],
    [
      "missing profile",
      [{ ...entry, firstName: null, lastName: null, serviceDescription: null }],
    ],
  ])("downloads a complete PDF for a %s report", async (_, reportRows) => {
    db.execute.mockResolvedValueOnce([reportRows]);

    const response = await request(app)
      .get("/api/reports/pdf")
      .set(ADMIN)
      .buffer(true)
      .parse((res, done) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
        res.on("error", done);
      })
      .expect(200)
      .expect("Content-Type", /application\/pdf/)
      .expect(
        "Content-Disposition",
        /attachment;.*queuesmart-report\.pdf/
      );

    const pdf = response.body.toString("latin1");

    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });
});