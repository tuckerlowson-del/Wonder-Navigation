const TYPES = new Set(["pothole", "flood", "accident", "roadwork", "danger", "traffic", "closure"]);
const TTL = { pothole: 14 * 86400, flood: 12 * 3600, accident: 6 * 3600, roadwork: 7 * 86400, danger: 24 * 3600, traffic: 2 * 3600, closure: 12 * 3600 };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

function json(data, status = 200, cacheControl = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cacheControl }
  });
}

async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

function distanceMeters(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function validCoordinates(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

function validBody(body) {
  return !!body && typeof body === "object" && !Array.isArray(body);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (path === "/health" && request.method === "GET") {
      return json({ ok: true, service: "NovaNav Community Reports", stage: 4 });
    }

    if (path === "/reports" && request.method === "GET") {
      if (!url.searchParams.has("lat") || !url.searchParams.has("lon")) {
        return json({ error: "Valid lat and lon are required" }, 400);
      }
      const lat = Number(url.searchParams.get("lat"));
      const lon = Number(url.searchParams.get("lon"));
      const radius = Math.min(25000, Math.max(500, Number(url.searchParams.get("radius")) || 10000));
      if (!validCoordinates(lat, lon)) return json({ error: "Valid lat and lon are required" }, 400);

      const dLat = radius / 111320;
      const dLon = radius / (111320 * Math.max(0.15, Math.cos(lat * Math.PI / 180)));
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("DELETE FROM reports WHERE expires_at<=?").bind(now).run();
      const result = await env.DB.prepare(
        "SELECT id,type,lat,lon,description,created_at,expires_at,upvotes,downvotes,source FROM reports WHERE expires_at>? AND lat BETWEEN ? AND ? AND lon BETWEEN ? AND ? ORDER BY created_at DESC LIMIT 500"
      ).bind(now, lat - dLat, lat + dLat, lon - dLon, lon + dLon).all();

      const reports = (result.results || [])
        .filter((item) => distanceMeters(lat, lon, Number(item.lat), Number(item.lon)) <= radius)
        .sort((a, b) => distanceMeters(lat, lon, a.lat, a.lon) - distanceMeters(lat, lon, b.lat, b.lon))
        .slice(0, 200);
      return json({ reports, source: "NovaNav community", updatedAt: now }, 200, "public, max-age=10, stale-while-revalidate=20");
    }

    if (path === "/reports" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!validBody(body)) return json({ error: "Invalid report details" }, 400);

      const type = String(body.type || "");
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      const description = typeof body.description === "string" ? body.description.trim().slice(0, 180) : "";
      const device = String(body.deviceId || "");
      if (!TYPES.has(type) || body.lat == null || body.lon == null ||
          !validCoordinates(lat, lon) || device.length < 12 || device.length > 100) {
        return json({ error: "Invalid report details" }, 400);
      }

      const now = Math.floor(Date.now() / 1000);
      const dLat = 100 / 111320;
      const dLon = 100 / (111320 * Math.max(0.15, Math.cos(lat * Math.PI / 180)));
      const duplicate = await env.DB.prepare(
        "SELECT id,type,lat,lon,description,created_at,expires_at,upvotes,downvotes,source FROM reports WHERE type=? AND created_at>? AND expires_at>? AND lat BETWEEN ? AND ? AND lon BETWEEN ? AND ? ORDER BY created_at DESC LIMIT 10"
      ).bind(type, now - 900, now, lat - dLat, lat + dLat, lon - dLon, lon + dLon).all();
      const nearbyDuplicate = (duplicate.results || []).find((item) =>
        distanceMeters(lat, lon, Number(item.lat), Number(item.lon)) <= 100
      );
      if (nearbyDuplicate) {
        return json({ error: "A similar active report was submitted nearby recently.", duplicate: nearbyDuplicate }, 409);
      }

      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const salt = env.REPORT_HASH_SALT || "novanav-community-report";
      const reporter = await hash(ip + "|" + salt);
      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM reports WHERE reporter_hash=? AND created_at>?"
      ).bind(reporter, now - 86400).first();
      if (Number(count && count.n || 0) >= 5) {
        return json({ error: "Daily report limit reached. Try again tomorrow." }, 429);
      }

      const id = crypto.randomUUID();
      const expires = now + (TTL[type] || 86400);
      await env.DB.prepare(
        "INSERT INTO reports(id,type,lat,lon,description,created_at,expires_at,reporter_hash) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(id, type, lat, lon, description, now, expires, reporter).run();
      return json({
        ok: true,
        report: { id, type, lat, lon, description, created_at: now, expires_at: expires, upvotes: 0, downvotes: 0, source: "community" }
      }, 201);
    }

    const voteMatch = path.match(/^\/reports\/([0-9a-f-]{36})\/vote$/i);
    if (voteMatch && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!validBody(body)) return json({ error: "Vote must be +1 or -1" }, 400);

      const vote = Number(body.vote);
      const device = String(body.deviceId || "");
      if (![-1, 1].includes(vote) || device.length < 12 || device.length > 100) {
        return json({ error: "Vote must be +1 or -1" }, 400);
      }

      const now = Math.floor(Date.now() / 1000);
      const voter = await hash(device);
      const voteCount = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM report_votes WHERE voter_hash=? AND created_at>?"
      ).bind(voter, now - 86400).first();
      if (Number(voteCount && voteCount.n || 0) >= 40) {
        return json({ error: "Daily voting limit reached. Try again tomorrow." }, 429);
      }

      const id = voteMatch[1];
      const active = await env.DB.prepare("SELECT id FROM reports WHERE id=? AND expires_at>?").bind(id, now).first();
      if (!active) return json({ error: "Report expired or not found" }, 404);

      const inserted = await env.DB.prepare(
        "INSERT OR IGNORE INTO report_votes(report_id,voter_hash,vote,created_at) VALUES(?,?,?,?)"
      ).bind(id, voter, vote, now).run();
      if (!inserted.meta || inserted.meta.changes !== 1) return json({ ok: true, alreadyVoted: true });

      await env.DB.prepare(
        "UPDATE reports SET upvotes=upvotes+CASE WHEN ?=1 THEN 1 ELSE 0 END,downvotes=downvotes+CASE WHEN ?=-1 THEN 1 ELSE 0 END WHERE id=?"
      ).bind(vote, vote, id).run();
      const report = await env.DB.prepare("SELECT id,upvotes,downvotes FROM reports WHERE id=?").bind(id).first();
      return json({ ok: true, report });
    }

    return json({ error: "Not found" }, 404);
  }
};
