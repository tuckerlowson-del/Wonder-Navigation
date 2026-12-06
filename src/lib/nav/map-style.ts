import { MAP_STYLES, type MapStyleId } from "@/lib/nav/types";

type StyleDoc = {
  version?: number;
  glyphs?: string;
  sprite?: string;
  sources: Record<string, Record<string, unknown>>;
  layers: Array<Record<string, unknown>>;
};

const SATELLITE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

function satelliteStyle(): StyleDoc {
  return {
    version: 8,
    sources: {
      satellite: {
        type: "raster",
        tiles: [SATELLITE],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      },
    },
    layers: [{ id: "satellite", type: "raster", source: "satellite" }],
  };
}

export async function buildStyle(id: MapStyleId): Promise<StyleDoc | string> {
  const spec = MAP_STYLES.find((item) => item.id === id) ?? MAP_STYLES[0];
  if (spec.mode === "satellite") return satelliteStyle();
  if (spec.mode === "hybrid") {
    const response = await fetch("https://tiles.openfreemap.org/styles/liberty");
    if (!response.ok) return satelliteStyle();
    const liberty = (await response.json()) as StyleDoc;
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
  return spec.url;
}

export function stylePitch(id: MapStyleId) {
  return MAP_STYLES.find((item) => item.id === id)?.pitch ?? 50;
}
