import { MAP_STYLES, type MapStyleId } from "@/lib/nav/types";

type StyleDoc = {
  version?: number;
  glyphs?: string;
  sprite?: string;
  sources: Record<string, Record<string, unknown>>;
  layers: Array<Record<string, unknown>>;
};

const SATELLITE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const STYLE_TIMEOUT_MS = 12000;

function satelliteStyle(): StyleDoc {
  return {
    version: 8,
    sources: {
      satellite: {
        type: "raster",
        tiles: [SATELLITE],
        tileSize: 256,
        maxzoom: 19,
        attribution: '<a href="https://goto.arcgisonline.com/maps/World_Imagery" target="_blank" rel="noopener noreferrer">Imagery © Esri, Vantor, Earthstar Geographics, and the GIS User Community</a>',
      },
    },
    layers: [{ id: "satellite", type: "raster", source: "satellite" }],
  };
}

async function fetchStyle(url: string): Promise<StyleDoc | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(STYLE_TIMEOUT_MS) });
    if (!response.ok) return null;
    return (await response.json()) as StyleDoc;
  } catch {
    return null;
  }
}

export async function buildStyle(id: MapStyleId): Promise<StyleDoc> {
  const spec = MAP_STYLES.find((item) => item.id === id) ?? MAP_STYLES[0];
  if (spec.mode === "satellite") return satelliteStyle();

  if (spec.mode === "hybrid") {
    const liberty = await fetchStyle("https://tiles.openfreemap.org/styles/liberty");
    if (!liberty?.sources?.openmaptiles) return satelliteStyle();
    const layers = liberty.layers.filter((layer) => {
      if (layer.source !== "openmaptiles") return false;
      const sourceLayer = String(layer["source-layer"] ?? "");
      if (layer.type === "symbol") return sourceLayer === "transportation_name" || sourceLayer === "place" || sourceLayer === "water_name";
      return layer.type === "line" && sourceLayer === "transportation";
    });
    for (const layer of layers) {
      const paint = (layer.paint as Record<string, unknown> | undefined) ?? {};
      if (layer.type === "line") layer.paint = { ...paint, "line-color": "#f3efe6", "line-opacity": 0.85 };
      if (layer.type === "symbol") layer.paint = { ...paint, "text-color": "#f3efe6", "text-halo-color": "#07090c", "text-halo-width": 1.2 };
    }
    return {
      version: 8,
      glyphs: liberty.glyphs,
      sprite: liberty.sprite,
      sources: { satellite: satelliteStyle().sources.satellite, openmaptiles: liberty.sources.openmaptiles },
      layers: [{ id: "satellite", type: "raster", source: "satellite" }, ...layers],
    };
  }

  if (!spec.url) return satelliteStyle();
  const vector = await fetchStyle(spec.url);
  if (!vector?.sources) return satelliteStyle();
  return vector;
}

export function stylePitch(id: MapStyleId) {
  return MAP_STYLES.find((item) => item.id === id)?.pitch ?? 50;
}
