import { createServerFn } from "@tanstack/react-start";
import { REPORT_TYPES, type Incident, type ReportId, type RouteOption, type Step } from "@/lib/nav/types";

export type Hit = { id: string; name: string; address: string; lat: number; lng: number; kind: string };

const UA = "WonderNavigation/1.0 (driving map)";
let lastNominatim = 0;
let nominatimChain: Promise<unknown> = Promise.resolve();

function pauseNominatim<T>(work: () => Promise<T>): Promise<T> {
  const run = nominatimChain.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastNominatim));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastNominatim = Date.now();
    return work();
  });
  nominatimChain = run.then(() => undefined, () => undefined);
  return run;
}

function num(value: unknown, min: number, max: number) {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function asRecord(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("Missing request.");
  return input as Record<string, unknown>;
}

async function nominatim(url: URL) {
  const response = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Place search failed (${response.status}).`);
  return response.json();
}

export const searchPlaces = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const q = String(body.q ?? "").trim().slice(0, 140);
    if (q.length < 2) throw new Error("Type at least two characters.");
    return {
      q,
      lat: body.lat == null ? null : num(body.lat, -90, 90),
      lng: body.lng == null ? null : num(body.lng, -180, 180),
      bounded: Boolean(body.bounded),
      span: num(body.span, 0.01, 2) ?? 0.12,
    };
  })
  .handler(async ({ data }): Promise<{ ok: true; hits: Hit[] } | { ok: false; error: string }> => {
    try {
      const hits = await pauseNominatim(async () => {
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("q", data.q);
        url.searchParams.set("limit", "8");
        url.searchParams.set("addressdetails", "1");
        if (data.lat != null && data.lng != null) {
          url.searchParams.set("lat", String(data.lat));
          url.searchParams.set("lon", String(data.lng));
          const d = data.span;
          url.searchParams.set("viewbox", `${data.lng - d},${data.lat + d},${data.lng + d},${data.lat - d}`);
          if (data.bounded) url.searchParams.set("bounded", "1");
        }
        const rows = (await nominatim(url)) as Array<Record<string, unknown>>;
        return rows.map((row) => ({
          id: String(row.place_id ?? `${row.lat},${row.lon}`),
          name: String(row.name || String(row.display_name ?? "").split(",")[0] || "Place"),
          address: String(row.display_name ?? ""),
          lat: Number(row.lat),
          lng: Number(row.lon),
          kind: String(row.type ?? row.category ?? "place"),
        }));
      });
      return { ok: true, hits: hits.filter((hit) => Number.isFinite(hit.lat) && Number.isFinite(hit.lng)) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Search failed." };
    }
  });

export const reversePlace = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const lat = num(body.lat, -90, 90);
    const lng = num(body.lng, -180, 180);
    if (lat == null || lng == null) throw new Error("That point is not on Earth.");
    return { lat, lng };
  })
  .handler(async ({ data }): Promise<{ ok: true; road: string | null; label: string } | { ok: false; error: string }> => {
    try {
      const parsed = await pauseNominatim(async () => {
        const url = new URL("https://nominatim.openstreetmap.org/reverse");
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("lat", String(data.lat));
        url.searchParams.set("lon", String(data.lng));
        url.searchParams.set("zoom", "18");
        return (await nominatim(url)) as { display_name?: string; address?: Record<string, string>; error?: string };
      });
      if (parsed.error) return { ok: false, error: "No address at this point." };
      const address = parsed.address ?? {};
      return { ok: true, road: address.road || address.pedestrian || address.path || null, label: parsed.display_name ?? "Unnamed place" };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Lookup failed." };
    }
  });

function parseMaxspeed(value: unknown): number | null {
  if (typeof value === "number") return value > 0 ? Math.round(value) : null;
  if (typeof value === "string") {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  }
  if (value && typeof value === "object") {
    const row = value as { speed?: number; unknown?: boolean; none?: boolean; unit?: string };
    if (row.unknown || row.none || row.speed == null) return null;
    const speed = row.unit === "mph" ? row.speed * 1.60934 : row.speed;
    return speed > 0 ? Math.round(speed) : null;
  }
  return null;
}

type OsrmRoute = {
  distance: number;
  duration: number;
  geometry?: { coordinates?: [number, number][] };
  legs?: Array<{
    summary?: string;
    steps?: Array<{ distance: number; duration: number; name?: string; ref?: string; maneuver?: { type?: string; modifier?: string; exit?: number; location?: [number, number] } }>;
    annotation?: { maxspeed?: unknown[] };
  }>;
};

function mapRoute(route: OsrmRoute): Omit<RouteOption, "label" | "id"> | null {
  const coords = route.geometry?.coordinates?.filter((pair) => Number.isFinite(pair[0]) && Number.isFinite(pair[1]));
  if (!coords || coords.length < 2) return null;
  const leg = route.legs?.[0];
  const steps: Step[] = (leg?.steps ?? []).map((step) => ({
    type: step.maneuver?.type ?? "continue",
    modifier: step.maneuver?.modifier ?? null,
    exit: typeof step.maneuver?.exit === "number" ? step.maneuver.exit : null,
    location: step.maneuver?.location ?? coords[0],
    name: step.name ?? "",
    ref: step.ref ?? null,
    distance: step.distance ?? 0,
    duration: step.duration ?? 0,
  }));
  const speeds = (leg?.annotation?.maxspeed ?? []).map(parseMaxspeed);
  return {
    distance: route.distance,
    duration: route.duration,
    summary: leg?.summary ?? "",
    geometry: coords,
    steps: steps.length ? steps : [{ type: "arrive", modifier: null, exit: null, location: coords[coords.length - 1], name: "", ref: null, distance: route.distance, duration: route.duration }],
    maxspeeds: coords.slice(0, -1).map((_, index) => speeds[index] ?? null),
  };
}

function labelRoutes(routes: Omit<RouteOption, "label" | "id">[]): RouteOption[] {
  const indexed = routes.map((route, index) => ({ route, index }));
  const byTime = [...indexed].sort((a, b) => a.route.duration - b.route.duration);
  const byDist = [...indexed].sort((a, b) => a.route.distance - b.route.distance);
  const used = new Set<number>();
  const out: RouteOption[] = [];
  const push = (item: (typeof indexed)[number] | undefined, label: RouteOption["label"]) => {
    if (!item || used.has(item.index)) return;
    used.add(item.index);
    out.push({ ...item.route, label, id: `${label}-${Math.round(item.route.duration)}-${item.index}` });
  };
  push(byTime[0], "Fastest");
  if (byDist[0] && byTime[0] && byDist[0].route.distance + 40 < byTime[0].route.distance) push(byDist[0], "Shortest");
  for (const item of indexed) push(item, "Alternative");
  return out;
}

const ROUTERS = ["https://router.project-osrm.org", "https://routing.openstreetmap.de/routed-car"];

async function osrm(from: { lng: number; lat: number }, to: { lng: number; lat: number }, avoidTolls: boolean) {
  let tollNote: string | null = null;
  let lastError = "No route service responded.";
  for (const base of ROUTERS) {
    const path = `${from.lng},${from.lat};${to.lng},${to.lat}`;
    const ask = async (exclude: boolean): Promise<{ code?: string; message?: string; routes?: OsrmRoute[] }> => {
      const url = `${base}/route/v1/driving/${path}?overview=full&geometries=geojson&steps=true&alternatives=true${exclude ? "&exclude=toll" : ""}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (exclude && (response.status === 400 || response.status === 404)) {
        tollNote = "This routing engine could not exclude tolls, so the routes may include them.";
        return ask(false);
      }
      if (!response.ok) throw new Error(`Routing failed (${response.status}).`);
      return (await response.json()) as { code?: string; message?: string; routes?: OsrmRoute[] };
    };
    try {
      let body = await ask(avoidTolls);
      if (avoidTolls && body.code !== "Ok") {
        tollNote = "This routing engine could not exclude tolls, so the routes may include them.";
        body = await ask(false);
      } else if (avoidTolls && !tollNote) {
        tollNote = "Toll exclusion was requested. The public engine does not list tolls on the card, so treat it as best-effort.";
      }
      if (body.code !== "Ok" || !body.routes?.length) {
        lastError = body.message || "No drivable route was found.";
        continue;
      }
      const mapped = body.routes.map(mapRoute).filter((route): route is Omit<RouteOption, "label" | "id"> => Boolean(route));
      if (!mapped.length) continue;
      return { routes: labelRoutes(mapped), tollNote };
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

export const planRoute = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const from = asRecord(body.from);
    const to = asRecord(body.to);
    const flat = num(from.lat, -90, 90);
    const flng = num(from.lng, -180, 180);
    const tlat = num(to.lat, -90, 90);
    const tlng = num(to.lng, -180, 180);
    if (flat == null || flng == null || tlat == null || tlng == null) throw new Error("Start or destination is invalid.");
    return { from: { lat: flat, lng: flng }, to: { lat: tlat, lng: tlng }, avoidTolls: Boolean(body.avoidTolls) };
  })
  .handler(async ({ data }): Promise<{ ok: true; routes: RouteOption[]; tollNote: string | null } | { ok: false; error: string }> => {
    try {
      const result = await osrm(data.from, data.to, data.avoidTolls);
      return { ok: true, routes: result.routes, tollNote: result.tollNote };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Routing failed." };
    }
  });

function skyLabel(code: number) {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Unknown";
}

export const readWeather = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const lat = num(body.lat, -90, 90);
    const lng = num(body.lng, -180, 180);
    if (lat == null || lng == null) throw new Error("That point is not on Earth.");
    return { lat, lng };
  })
  .handler(async ({ data }): Promise<{ ok: true; weather: { tempC: number; label: string; precipMm: number; windKmh: number } } | { ok: false; error: string }> => {
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", data.lat.toFixed(3));
      url.searchParams.set("longitude", data.lng.toFixed(3));
      url.searchParams.set("current", "temperature_2m,weather_code,wind_speed_10m,precipitation");
      url.searchParams.set("wind_speed_unit", "kmh");
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) return { ok: false, error: "Weather model did not respond." };
      const body = (await response.json()) as { current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number; precipitation?: number } };
      const current = body.current;
      if (!current || typeof current.temperature_2m !== "number" || typeof current.weather_code !== "number") {
        return { ok: false, error: "Weather model had no reading." };
      }
      return {
        ok: true,
        weather: {
          tempC: current.temperature_2m,
          label: skyLabel(current.weather_code),
          precipMm: typeof current.precipitation === "number" ? current.precipitation : 0,
          windKmh: typeof current.wind_speed_10m === "number" ? current.wind_speed_10m : 0,
        },
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Weather lookup failed." };
    }
  });

const writeBucket = { n: 0, reset: 0 };
function allowWrite() {
  const now = Date.now();
  if (now > writeBucket.reset) {
    writeBucket.n = 0;
    writeBucket.reset = now + 60_000;
  }
  writeBucket.n += 1;
  return writeBucket.n <= 20;
}

function cleanNote(value: unknown) {
  const note = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (/@/.test(note) || /\d{7,}/.test(note)) throw new Error("Leave out phone numbers and email addresses.");
  return note;
}

type IncidentRow = {
  id: string; category: string; lat: number; lng: number; note: string;
  confirmations: number; disputes: number; created_at: string; expires_at: string;
};

function toIncident(row: IncidentRow): Incident | null {
  if (!REPORT_TYPES.some((item) => item.id === row.category)) return null;
  return {
    id: row.id, category: row.category as ReportId, lat: Number(row.lat), lng: Number(row.lng),
    note: row.note, confirmations: Number(row.confirmations), disputes: Number(row.disputes),
    createdAt: row.created_at, expiresAt: row.expires_at,
  };
}

export const listIncidents = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const south = num(body.south, -90, 90);
    const north = num(body.north, -90, 90);
    const west = num(body.west, -180, 180);
    const east = num(body.east, -180, 180);
    if (south == null || north == null || west == null || east == null || north <= south || east <= west) {
      throw new Error("Map area is invalid.");
    }
    return { south, north, west, east };
  })
  .handler(async ({ data }): Promise<{ ok: true; incidents: Incident[]; clipped: boolean } | { ok: false; error: string }> => {
    if (data.north - data.south > 3 || data.east - data.west > 3) return { ok: true, incidents: [], clipped: true };
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      await sql`delete from incidents where expires_at < now() - interval '2 days'`;
      const rows = await sql.query<IncidentRow>(
        `select id, category, lat, lng, note, confirmations, disputes,
           to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at,
           to_char(expires_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as expires_at
         from incidents
         where expires_at > now() and disputes < confirmations + 2
           and lat between $1 and $2 and lng between $3 and $4
         order by created_at desc limit 200`,
        [data.south, data.north, data.west, data.east],
      );
      return { ok: true, incidents: rows.map(toIncident).filter((row): row is Incident => Boolean(row)), clipped: false };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Reports could not be loaded." };
    }
  });

export const createIncident = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const category = String(body.category ?? "");
    if (!REPORT_TYPES.some((item) => item.id === category)) throw new Error("Unknown report type.");
    const lat = num(body.lat, -90, 90);
    const lng = num(body.lng, -180, 180);
    if (lat == null || lng == null) throw new Error("That point is not on Earth.");
    return { category: category as ReportId, lat, lng, note: cleanNote(body.note) };
  })
  .handler(async ({ data }): Promise<{ ok: true; id: string; merged: boolean } | { ok: false; error: string }> => {
    if (!allowWrite()) return { ok: false, error: "Too many reports just now. Wait a minute." };
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      const meta = REPORT_TYPES.find((item) => item.id === data.category)!;
      const cos = Math.cos((data.lat * Math.PI) / 180);
      const existing = await sql<{ id: string }>`
        select id from incidents
        where category = ${data.category} and expires_at > now()
          and (lat - ${data.lat}) * (lat - ${data.lat})
            + ((lng - ${data.lng}) * ${cos}) * ((lng - ${data.lng}) * ${cos}) < ${0.00072 * 0.00072}
        limit 1
      `;
      if (existing[0]) {
        await sql`update incidents set confirmations = confirmations + 1 where id = ${existing[0].id}`;
        return { ok: true, id: existing[0].id, merged: true };
      }
      const id = crypto.randomUUID();
      await sql`
        insert into incidents (id, category, lat, lng, note, confirmations, disputes, expires_at)
        values (${id}, ${data.category}, ${data.lat}, ${data.lng}, ${data.note}, 1, 0, now() + (${meta.ttlMin} * interval '1 minute'))
      `;
      return { ok: true, id, merged: false };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "The report could not be saved." };
    }
  });

export const confirmIncident = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = String(asRecord(input).id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Unknown report.");
    return { id };
  })
  .handler(async ({ data }): Promise<{ ok: true; confirmations: number } | { ok: false; error: string }> => {
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      const rows = await sql<{ confirmations: number }>`
        update incidents set confirmations = confirmations + 1
        where id = ${data.id} and expires_at > now() returning confirmations
      `;
      if (!rows[0]) return { ok: false, error: "That report has expired." };
      return { ok: true, confirmations: Number(rows[0].confirmations) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not confirm." };
    }
  });

export const disputeIncident = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = String(asRecord(input).id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Unknown report.");
    return { id };
  })
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      await sql`update incidents set disputes = disputes + 1 where id = ${data.id} and expires_at > now()`;
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not update the report." };
    }
  });

const aiBucket = { n: 0, reset: 0 };

export const askCopilot = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const question = String(body.question ?? "").trim().slice(0, 400);
    const context = String(body.context ?? "").trim().slice(0, 900);
    if (question.length < 2) throw new Error("Ask a short question.");
    return { question, context };
  })
  .handler(async ({ data }): Promise<{ ok: true; text: string } | { ok: false; error: string }> => {
    const now = Date.now();
    if (now > aiBucket.reset) {
      aiBucket.n = 0;
      aiBucket.reset = now + 60 * 60 * 1000;
    }
    aiBucket.n += 1;
    if (aiBucket.n > 24) return { ok: false, error: "The copilot is paused for a while. Built-in commands still work." };
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "The copilot model is not available here. Try “nearest fuel” or “take me home”." };
    try {
      const response = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model: "grok-4.5",
          max_tokens: 160,
          temperature: 0.2,
          messages: [
            { role: "system", content: "You are Wonder Navigation, a driving copilot. One or two short sentences. Never invent traffic, speed limits, closures, or business facts. If the context lacks a fact, say you do not know. Do not tell the driver to look at the phone. Times are OpenStreetMap speeds, not live traffic." },
            { role: "user", content: `Context:\n${data.context}\n\nQuestion: ${data.question}` },
          ],
        }),
      });
      if (!response.ok) return { ok: false, error: `Copilot error ${response.status}.` };
      const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = body.choices?.[0]?.message?.content?.trim();
      if (!text) return { ok: false, error: "The copilot returned an empty reply." };
      return { ok: true, text: text.slice(0, 500) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Copilot failed." };
    }
  });
