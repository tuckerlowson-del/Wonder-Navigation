type Fly = { lng: number; lat: number; zoom?: number };
const flyers = new Set<(fly: Fly) => void>();
const fitters = new Set<(lines: [number, number][][]) => void>();
const northers = new Set<() => void>();

export function flyTo(fly: Fly) {
  flyers.forEach((fn) => fn(fly));
}
export function onFlyTo(fn: (fly: Fly) => void) {
  flyers.add(fn);
  return () => { flyers.delete(fn); };
}
export function fitLines(lines: [number, number][][]) {
  fitters.forEach((fn) => fn(lines));
}
export function onFitLines(fn: (lines: [number, number][][]) => void) {
  fitters.add(fn);
  return () => { fitters.delete(fn); };
}
export function resetNorth() {
  northers.forEach((fn) => fn());
}
export function onResetNorth(fn: () => void) {
  northers.add(fn);
  return () => { northers.delete(fn); };
}
