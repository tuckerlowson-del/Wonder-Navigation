export type Region = { id: string; name: string; west: number; south: number; east: number; north: number };

export const REGIONS: Region[] = [
  { id: "sandton", name: "Sandton", west: 28.01, south: -26.15, east: 28.1, north: -26.07 },
  { id: "jhb", name: "Johannesburg centre", west: 28.01, south: -26.24, east: 28.09, north: -26.17 },
  { id: "pretoria", name: "Pretoria centre", west: 28.16, south: -25.79, east: 28.28, north: -25.7 },
  { id: "capetown", name: "Cape Town centre", west: 18.39, south: -33.96, east: 18.47, north: -33.89 },
  { id: "durban", name: "Durban centre", west: 30.98, south: -29.89, east: 31.06, north: -29.83 },
  { id: "roodepoort", name: "Roodepoort", west: 27.91, south: -26.21, east: 27.98, north: -26.15 },
  { id: "cosmo", name: "Cosmo City", west: 27.9108, south: -26.0419, east: 27.9508, north: -26.0019 },
];

function tileXY(lng: number, lat: number, z: number) {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const s = Math.sin((lat * Math.PI) / 180);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return { x, y };
}

export function regionTiles(region: Region) {
  const tiles: [number, number, number][] = [];
  for (let z = 12; z <= 15; z += 1) {
    const a = tileXY(region.west, region.north, z);
    const b = tileXY(region.east, region.south, z);
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x += 1) {
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) tiles.push([z, x, y]);
    }
    if (tiles.length > 180) return tiles.filter((tile) => tile[0] < 15).slice(0, 180);
  }
  return tiles.slice(0, 180);
}

async function tileTemplate() {
  const saved = localStorage.getItem("meridian-tile-template");
  if (saved) return saved;
  const response = await fetch("https://tiles.openfreemap.org/backup_planet");
  if (!response.ok) throw new Error("Could not read the map tile index.");
  const body = (await response.json()) as { tiles?: string[] };
  const template = body.tiles?.[0];
  if (!template) throw new Error("The map tile index had no tiles.");
  localStorage.setItem("meridian-tile-template", template);
  return template;
}

export async function downloadRegion(region: Region, onProgress: (done: number, total: number) => void, signal: AbortSignal) {
  if (typeof caches === "undefined") throw new Error("This browser cannot store map tiles.");
  const template = await tileTemplate();
  const tiles = regionTiles(region);
  const cache = await caches.open("meridian-tiles-v1");
  let done = 0;
  for (const [z, x, y] of tiles) {
    if (signal.aborted) throw new Error("Download cancelled.");
    const url = template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
    if (!(await cache.match(url))) {
      const response = await fetch(url, { signal });
      if (response.ok) await cache.put(url, response);
    }
    done += 1;
    onProgress(done, tiles.length);
  }
  return tiles.length;
}
