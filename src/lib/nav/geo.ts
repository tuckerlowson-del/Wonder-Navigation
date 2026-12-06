import type { RouteOption, Step } from "@/lib/nav/types";

export type LonLat = [number, number];

export function haversine(a: LonLat, b: LonLat): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const lat1 = a[1] * rad;
  const lat2 = b[1] * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x =
    Math.cos(a[1] * rad) * Math.sin(b[1] * rad) -
    Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function destination(a: LonLat, bearing: number, distanceM: number): LonLat {
  const R = 6371000;
  const δ = distanceM / R;
  const θ = (bearing * Math.PI) / 180;
  const φ1 = (a[1] * Math.PI) / 180;
  const λ1 = (a[0] * Math.PI) / 180;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [(((λ2 * 180) / Math.PI + 540) % 360) - 180, (φ2 * 180) / Math.PI];
}

export function circleRing(center: LonLat, radiusM: number, steps = 48): LonLat[] {
  const ring: LonLat[] = [];
  for (let i = 0; i <= steps; i += 1) ring.push(destination(center, (i / steps) * 360, radiusM));
  return ring;
}

export type Progress = { along: number; total: number; fromLine: number; seg: number; bearing: number; point: LonLat };

export function routeProgress(line: LonLat[], here: LonLat): Progress | null {
  if (line.length < 2) return null;
  let best = Infinity;
  let bestAlong = 0;
  let bestPoint: LonLat = line[0];
  let bestBearing = 0;
  let bestSeg = 0;
  let cum = 0;
  const cos = Math.cos((here[1] * Math.PI) / 180);
  const X = (p: LonLat) => p[0] * 111320 * cos;
  const Y = (p: LonLat) => p[1] * 110540;
  const hx = X(here);
  const hy = Y(here);
  for (let i = 0; i < line.length - 1; i += 1) {
    const a = line[i];
    const b = line[i + 1];
    const len = haversine(a, b);
    const ax = X(a);
    const ay = Y(a);
    const dx = X(b) - ax;
    const dy = Y(b) - ay;
    const seg2 = dx * dx + dy * dy;
    let t = seg2 < 1e-6 ? 0 : ((hx - ax) * dx + (hy - ay) * dy) / seg2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ax + dx * t - hx, ay + dy * t - hy);
    if (d < best) {
      best = d;
      bestAlong = cum + len * t;
      bestPoint = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      bestBearing = bearingDeg(a, b);
      bestSeg = i;
    }
    cum += len;
  }
  return { along: bestAlong, total: cum, fromLine: best, seg: bestSeg, bearing: bestBearing, point: bestPoint };
}

export function pointAtDistance(line: LonLat[], distance: number): { point: LonLat; bearing: number } {
  let cum = 0;
  for (let i = 0; i < line.length - 1; i += 1) {
    const len = haversine(line[i], line[i + 1]);
    if (cum + len >= distance || i === line.length - 2) {
      const t = len < 0.1 ? 0 : Math.max(0, Math.min(1, (distance - cum) / len));
      const a = line[i];
      const b = line[i + 1];
      return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], bearing: bearingDeg(a, b) };
    }
    cum += len;
  }
  return { point: line[line.length - 1], bearing: 0 };
}

export function sliceLine(line: LonLat[], distance: number): LonLat[] {
  if (line.length < 2) return line.slice();
  const out: LonLat[] = [line[0]];
  let cum = 0;
  for (let i = 0; i < line.length - 1; i += 1) {
    const len = haversine(line[i], line[i + 1]);
    if (cum + len >= distance) {
      out.push(pointAtDistance(line, distance).point);
      return out;
    }
    cum += len;
    out.push(line[i + 1]);
  }
  return out;
}

export function stepCursor(steps: Step[], along: number) {
  let cum = 0;
  for (let i = 0; i < steps.length; i += 1) {
    const next = cum + Math.max(0, steps[i].distance);
    if (along < next - 5 || i === steps.length - 1) {
      return { index: i, remaining: Math.max(0, next - along), into: Math.max(0, along - cum) };
    }
    cum = next;
  }
  return { index: 0, remaining: 0, into: 0 };
}

export function remainingSeconds(steps: Step[], along: number): number {
  const cursor = stepCursor(steps, along);
  const step = steps[cursor.index];
  if (!step) return 0;
  const frac = step.distance > 1 ? cursor.remaining / step.distance : 0;
  let t = step.duration * frac;
  for (let i = cursor.index + 1; i < steps.length; i += 1) t += steps[i].duration;
  return Math.max(0, t);
}

export function upcoming(steps: Step[], along: number) {
  const cursor = stepCursor(steps, along);
  const index = Math.min(steps.length - 1, cursor.index === steps.length - 1 ? cursor.index : cursor.index + 1);
  return { step: steps[index], index, distance: cursor.remaining, cursor };
}

export function bboxOf(lines: LonLat[][]) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const line of lines) {
    for (const [lng, lat] of line) {
      west = Math.min(west, lng);
      east = Math.max(east, lng);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
    }
  }
  if (!Number.isFinite(west)) return null;
  return { west, south, east, north };
}

export function cardinal(bearing: number | null): string {
  if (bearing == null || Number.isNaN(bearing)) return "—";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const n = ((bearing % 360) + 360) % 360;
  return dirs[Math.round(n / 45) % 8];
}

export function formatDistance(meters: number, units: "km" | "mi"): string {
  const m = Math.max(0, meters);
  if (!Number.isFinite(m)) return "—";
  if (units === "mi") {
    const miles = m / 1609.344;
    if (miles < 0.2) return `${Math.round(m * 3.28084)} ft`;
    return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
  }
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = m / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  if (h <= 0) return `${Math.max(1, Math.round(s / 60))} min`;
  return `${h} h ${Math.max(0, Math.round((s % 3600) / 60))} min`;
}

export function formatEta(seconds: number): string {
  return new Date(Date.now() + Math.max(0, seconds) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatSpeed(mps: number | null, units: "km" | "mi"): number | null {
  if (mps == null || !Number.isFinite(mps) || mps < 0) return null;
  const kmh = mps * 3.6;
  return units === "mi" ? Math.round(kmh / 1.60934) : Math.round(kmh);
}

export function relativeTime(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "recently";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 36) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function routeLimit(route: RouteOption, seg: number): number | null {
  const value = route.maxspeeds[seg];
  return typeof value === "number" && value > 0 ? value : null;
}
