import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

class MockStatement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  async first() {
    const [a, b] = this.args;
    if (this.sql.includes("COUNT(*) AS n FROM reports")) {
      return { n: this.db.reports.filter((r) => r.reporter_hash === a && r.created_at > b).length };
    }
    if (this.sql.includes("COUNT(*) AS n FROM report_votes")) {
      return { n: this.db.votes.filter((v) => v.voter_hash === a && v.created_at > b).length };
    }
    if (this.sql.startsWith("SELECT id FROM reports")) {
      const report = this.db.reports.find((r) => r.id === a && r.expires_at > b);
      return report ? { id: report.id } : null;
    }
    if (this.sql.startsWith("SELECT id,upvotes,downvotes FROM reports")) {
      const report = this.db.reports.find((r) => r.id === a);
      return report ? { id: report.id, upvotes: report.upvotes, downvotes: report.downvotes } : null;
    }
    return null;
  }
  async all() {
    if (this.sql.includes("FROM reports WHERE type=?")) {
      const [type, createdAfter, expiresAfter, minLat, maxLat, minLon, maxLon] = this.args;
      return { results: this.db.reports.filter((r) =>
        r.type === type && r.created_at > createdAfter && r.expires_at > expiresAfter &&
        r.lat >= minLat && r.lat <= maxLat && r.lon >= minLon && r.lon <= maxLon
      ) };
    }
    if (this.sql.includes("FROM reports WHERE expires_at>?")) {
      const [expiresAfter, minLat, maxLat, minLon, maxLon] = this.args;
      return { results: this.db.reports.filter((r) =>
        r.expires_at > expiresAfter && r.lat >= minLat && r.lat <= maxLat &&
        r.lon >= minLon && r.lon <= maxLon
      ).sort((a, b) => b.created_at - a.created_at).slice(0, 500) };
    }
    return { results: [] };
  }
  async run() {
    if (this.sql.startsWith("DELETE FROM reports")) {
      const [expiresBefore] = this.args;
      const before = this.db.reports.length;
      this.db.reports = this.db.reports.filter((r) => r.expires_at > expiresBefore);
      return { meta: { changes: before - this.db.reports.length } };
    }
    if (this.sql.startsWith("INSERT INTO reports")) {
      const [id, type, lat, lon, description, created_at, expires_at, reporter_hash] = this.args;
      this.db.reports.push({ id, type, lat, lon, description, created_at, expires_at, reporter_hash, upvotes: 0, downvotes: 0, source: "community" });
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith("INSERT OR IGNORE INTO report_votes")) {
      const [report_id, voter_hash, vote, created_at] = this.args;
      if (this.db.votes.some((v) => v.report_id === report_id && v.voter_hash === voter_hash)) return { meta: { changes: 0 } };
      this.db.votes.push({ report_id, voter_hash, vote, created_at });
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith("UPDATE reports SET upvotes")) {
      const [up, down, id] = this.args;
      const report = this.db.reports.find((r) => r.id === id);
      if (report) {
        if (up === 1) report.upvotes += 1;
        if (down === -1) report.downvotes += 1;
      }
      return { meta: { changes: report ? 1 : 0 } };
    }
    return { meta: { changes: 0 } };
  }
}

class MockDB {
  constructor() { this.reports = []; this.votes = []; }
  prepare(sql) { return new MockStatement(this, sql); }
}

function makeEnv() { return { DB: new MockDB(), REPORT_HASH_SALT: "test-only-salt" }; }
function request(path, method = "GET", body, ip = "203.0.113.10") {
  return new Request("https://reports.test" + path, {
    method,
    headers: { "CF-Connecting-IP": ip, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}
const device = "test-device-00000001";

test("health endpoint reports the correct service", async () => {
  const response = await worker.fetch(request("/health"), makeEnv());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).service, "NovaNav Community Reports");
});

test("GET reports requires explicit valid coordinates", async () => {
  const env = makeEnv();
  assert.equal((await worker.fetch(request("/reports"), env)).status, 400);
  assert.equal((await worker.fetch(request("/reports?lat=999&lon=0"), env)).status, 400);
});

test("report creation validates payloads and accepts a valid report", async () => {
  const env = makeEnv();
  assert.equal((await worker.fetch(request("/reports", "POST", null), env)).status, 400);
  assert.equal((await worker.fetch(request("/reports", "POST", { type: "unknown", lat: 0, lon: 0, deviceId: device }), env)).status, 400);
  const response = await worker.fetch(request("/reports", "POST", { type: "pothole", lat: -26.2, lon: 28.0, description: "Large pothole", deviceId: device }), env);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).report.type, "pothole");
});

test("nearby duplicate reports are rejected", async () => {
  const env = makeEnv();
  const body = { type: "flood", lat: -26.2, lon: 28.0, description: "Flooding", deviceId: device };
  assert.equal((await worker.fetch(request("/reports", "POST", body), env)).status, 201);
  const duplicate = await worker.fetch(request("/reports", "POST", { ...body, lat: -26.2002, lon: 28.0002 }), env);
  assert.equal(duplicate.status, 409);
  assert.ok((await duplicate.json()).duplicate);
});

test("report creation enforces a daily per-IP limit", async () => {
  const env = makeEnv();
  const types = ["pothole", "flood", "accident", "roadwork", "danger"];
  for (let i = 0; i < types.length; i++) {
    const response = await worker.fetch(request("/reports", "POST", {
      type: types[i], lat: -26.2 + i * 0.003, lon: 28, deviceId: device
    }), env);
    assert.equal(response.status, 201);
  }
  const limited = await worker.fetch(request("/reports", "POST", {
    type: "traffic", lat: -26.23, lon: 28, deviceId: device
  }), env);
  assert.equal(limited.status, 429);
});

test("report retrieval applies a circular radius filter", async () => {
  const env = makeEnv();
  const now = Math.floor(Date.now() / 1000);
  env.DB.reports.push(
    { id: "inside", type: "pothole", lat: -26.2, lon: 28, created_at: now, expires_at: now + 600, upvotes: 0, downvotes: 0, source: "community" },
    { id: "outside", type: "pothole", lat: -26.2, lon: 28.02, created_at: now, expires_at: now + 600, upvotes: 0, downvotes: 0, source: "community" }
  );
  const response = await worker.fetch(request("/reports?lat=-26.2&lon=28&radius=1000"), env);
  const data = await response.json();
  assert.deepEqual(data.reports.map((r) => r.id), ["inside"]);
});

test("votes are validated and duplicate device votes are ignored", async () => {
  const env = makeEnv();
  const created = await worker.fetch(request("/reports", "POST", {
    type: "closure", lat: -26.2, lon: 28, deviceId: device
  }), env);
  const report = (await created.json()).report;
  assert.equal((await worker.fetch(request("/reports/" + report.id + "/vote", "POST", { vote: 0, deviceId: device }), env)).status, 400);
  const first = await worker.fetch(request("/reports/" + report.id + "/vote", "POST", { vote: 1, deviceId: device }), env);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).report.upvotes, 1);
  const second = await worker.fetch(request("/reports/" + report.id + "/vote", "POST", { vote: -1, deviceId: device }), env);
  assert.equal((await second.json()).alreadyVoted, true);
  assert.equal(env.DB.reports[0].upvotes, 1);
});
