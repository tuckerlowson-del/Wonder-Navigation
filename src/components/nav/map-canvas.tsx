import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { onFitLines, onFlyTo, onResetNorth } from "@/lib/nav/bridge";
import { circleRing, routeProgress, sliceLine } from "@/lib/nav/geo";
import { buildStyle, stylePitch } from "@/lib/nav/map-style";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { useNav } from "@/lib/nav/store";
import { reportMeta } from "@/lib/nav/types";

function cssVar(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function cameraFor(speedMps: number | null, mode: "auto" | "city" | "highway", near: boolean) {
  const kmh = (speedMps ?? 0) * 3.6;
  if (mode === "city") return { zoom: near ? 17.2 : 16.4, pitch: 64 };
  if (mode === "highway") return { zoom: near ? 15.6 : 14.6, pitch: 48 };
  if (kmh > 90) return { zoom: near ? 16 : 14.8, pitch: 50 };
  if (kmh > 50) return { zoom: near ? 16.6 : 15.5, pitch: 56 };
  return { zoom: near ? 17.2 : 16.3, pitch: 60 };
}

export function MapCanvas() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let map: import("maplibre-gl").Map | null = null;
    let marker: import("maplibre-gl").Marker | null = null;
    let dead = false;
    let token = 0;
    let applied = "";
    let lastCam = "";
    let lastPreviewCam = 0;
    const stops: Array<() => void> = [];

    const paint = () => {
      if (!map?.isStyleLoaded()) return;
      const state = useNav.getState();
      const routeColor = cssVar("--color-route", "#f0a202");
      const muted = cssVar("--color-muted", "#9aa3ae");
      const building = cssVar("--color-building", "#232c38");
      if (state.settings.buildings && map.getSource("openmaptiles")) {
        if (map.getLayer("building")) map.setLayoutProperty("building", "visibility", "none");
        if (!map.getLayer("meridian-buildings")) {
          const before = map.getStyle().layers?.find((layer) => layer.type === "symbol")?.id;
          try {
            map.addLayer({
              id: "meridian-buildings",
              type: "fill-extrusion",
              source: "openmaptiles",
              "source-layer": "building",
              minzoom: 14,
              filter: ["!=", ["get", "hide_3d"], true],
              paint: {
                "fill-extrusion-color": building,
                "fill-extrusion-height": ["case", [">", ["to-number", ["get", "render_height"], 0], 0], ["to-number", ["get", "render_height"], 0], 8],
                "fill-extrusion-base": ["to-number", ["get", "render_min_height"], 0],
                "fill-extrusion-opacity": 0.9,
              },
            }, before);
          } catch { /* style has no building source-layer */ }
        } else {
          map.setPaintProperty("meridian-buildings", "fill-extrusion-color", building);
        }
      } else if (map.getLayer("meridian-buildings")) {
        map.removeLayer("meridian-buildings");
        if (map.getLayer("building")) map.setLayoutProperty("building", "visibility", "visible");
      }
      if (state.settings.terrain) {
        if (!map.getSource("meridian-dem")) {
          const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
          map.addSource("meridian-dem", {
            type: "raster-dem",
            tiles: [`${window.location.origin}${prefix}/api/dem/{z}/{x}/{y}`],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 12,
          });
        }
        map.setTerrain({ source: "meridian-dem", exaggeration: state.settings.mapStyle === "terrain" ? 1.6 : 1.12 });
      } else if (map.getTerrain()) {
        map.setTerrain(null);
      }
      const session = state.session;
      const routes = session?.routes ?? [];
      (map.getSource("meridian-routes") as import("maplibre-gl").GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: routes.map((route) => ({
          type: "Feature",
          properties: { selected: route.id === session?.selectedId },
          geometry: { type: "LineString", coordinates: route.geometry },
        })),
      });
      if (map.getLayer("meridian-route-line")) {
        map.setPaintProperty("meridian-route-line", "line-color", ["case", ["==", ["get", "selected"], true], routeColor, muted]);
      }
      const selected = routes.find((route) => route.id === session?.selectedId) ?? null;
      const progress = selected && state.fix ? routeProgress(selected.geometry, [state.fix.lng, state.fix.lat]) : null;
      (map.getSource("meridian-traveled") as import("maplibre-gl").GeoJSONSource | undefined)?.setData({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: selected && progress ? sliceLine(selected.geometry, progress.along) : [] },
      });
      (map.getSource("meridian-incidents") as import("maplibre-gl").GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: state.incidents.map((incident) => ({
          type: "Feature",
          properties: { id: incident.id, tone: reportMeta(incident.category)?.tone ?? "info" },
          geometry: { type: "Point", coordinates: [incident.lng, incident.lat] },
        })),
      });
      const fix = state.fix;
      (map.getSource("meridian-accuracy") as import("maplibre-gl").GeoJSONSource | undefined)?.setData(
        fix && fix.source === "gps" && fix.accuracy >= 12 && fix.accuracy < 500
          ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [circleRing([fix.lng, fix.lat], fix.accuracy)] } }
          : { type: "FeatureCollection", features: [] },
      );
      if (marker) {
        if (!fix) marker.remove();
        else {
          marker.setLngLat([fix.lng, fix.lat]).addTo(map);
          marker.setRotation(fix.heading ?? progress?.bearing ?? 0);
          marker.getElement().classList.toggle("is-preview", fix.source === "preview");
        }
      }
      if (state.follow && fix && (session?.phase === "drive" || fix.source === "gps")) {
        const near = Boolean(progress && progress.total - progress.along < 180);
        const cam = cameraFor(fix.speedMps, state.settings.camera, near);
        const bearing = fix.heading ?? progress?.bearing ?? map.getBearing();
        const key = `${fix.lng.toFixed(4)}|${Math.round(bearing)}|${cam.zoom}`;
        if (key !== lastCam) {
          const now = performance.now();
          if (fix.source === "preview" && now - lastPreviewCam < 480) {
            /* let the previous glide finish; a jump every frame aborts tile loads */
          } else {
            lastCam = key;
            const target = { center: [fix.lng, fix.lat] as [number, number], bearing, zoom: cam.zoom, pitch: cam.pitch };
            if (fix.source === "preview") {
              lastPreviewCam = now;
              map.easeTo({ ...target, duration: 520, essential: true });
            } else map.easeTo({ ...target, duration: 900, essential: true });
          }
        }
      }
    };

    const ensure = (ml: typeof import("maplibre-gl")) => {
      if (!map) return;
      if (!map.getSource("meridian-routes")) {
        map.addSource("meridian-routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "meridian-route-case", type: "line", source: "meridian-routes", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#07090c", "line-width": 9, "line-opacity": 0.4 } });
        map.addLayer({ id: "meridian-route-line", type: "line", source: "meridian-routes", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#f0a202", "line-width": ["case", ["==", ["get", "selected"], true], 7, 3], "line-opacity": ["case", ["==", ["get", "selected"], true], 1, 0.45] } });
      }
      if (!map.getSource("meridian-traveled")) {
        map.addSource("meridian-traveled", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "meridian-traveled", type: "line", source: "meridian-traveled", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#f3efe6", "line-width": 2, "line-opacity": 0.35 } });
      }
      if (!map.getSource("meridian-accuracy")) {
        map.addSource("meridian-accuracy", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "meridian-accuracy", type: "fill", source: "meridian-accuracy", paint: { "fill-color": "#8ec8ff", "fill-opacity": 0.16 } });
      }
      if (!map.getSource("meridian-incidents")) {
        map.addSource("meridian-incidents", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "meridian-incidents", type: "circle", source: "meridian-incidents", paint: { "circle-radius": 7, "circle-color": ["match", ["get", "tone"], "danger", "#ff5c4a", "warn", "#f0a202", "info", "#8ec8ff", "#9aa3ae"], "circle-stroke-width": 2, "circle-stroke-color": "#f3efe6" } });
      }
      if (!marker) {
        const node = document.createElement("div");
        node.className = "puck";
        node.innerHTML = '<div class="puck-arrow"></div><div class="puck-core"></div>';
        marker = new ml.Marker({ element: node, rotationAlignment: "map", pitchAlignment: "map" });
      }
      paint();
    };

    void (async () => {
      const ml = await import("maplibre-gl");
      if (dead || !host.current) return;
      const initial = useNav.getState().settings.mapStyle;
      applied = initial;
      const style = await buildStyle(initial);
      if (dead || !host.current) return;
      map = new ml.Map({
        container: host.current,
        style: style as import("maplibre-gl").StyleSpecification,
        center: [24, -12],
        zoom: 1.6,
        attributionControl: false,
        cooperativeGestures: false,
        fadeDuration: 60,
        maxPitch: 70,
      });
      map.addControl(new ml.AttributionControl({ compact: true }), "bottom-right");
      try { map.setProjection({ type: "globe" }); } catch { /* globe unavailable */ }
      const resize = () => { try { map?.resize(); } catch { /* removed */ } };
      resize();
      const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
      ro?.observe(host.current);
      stops.push(() => ro?.disconnect());
      window.addEventListener("orientationchange", resize);
      stops.push(() => window.removeEventListener("orientationchange", resize));
      map.on("styleimagemissing", (event) => {
        if (!map || map.hasImage(event.id)) return;
        map.addImage(event.id, { width: 1, height: 1, data: new Uint8Array(4) });
      });
      map.on("error", (event) => {
        const message = event.error?.message ?? "";
        if (/tile|glyph|sprite|ajax|fetch|dem|signal/i.test(message)) return;
        useNav.getState().setMapError(message || "The map hit a problem.");
      });
      map.on("load", () => {
        if (!map) return;
        resize();
        ensure(ml);
        useNav.getState().setMapError(null);
        const fix = useNav.getState().fix;
        map.flyTo({
          center: fix ? [fix.lng, fix.lat] : [28.0524, -26.109],
          zoom: fix ? 16 : 15.3,
          pitch: stylePitch(useNav.getState().settings.mapStyle),
          bearing: fix?.heading ?? 16,
          duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2200,
          essential: true,
        });
      });
      map.on("zoom", () => {
        if (!map) return;
        const zoom = map.getZoom();
        const type = map.getProjection()?.type;
        if (zoom < 3.2 && type !== "globe") map.setProjection({ type: "globe" });
        if (zoom > 5 && type === "globe") map.setProjection({ type: "mercator" });
      });
      map.on("dragstart", () => useNav.getState().setFollow(false));
      map.on("move", () => {
        if (!map) return;
        const center = map.getCenter();
        useNav.getState().setView({ lng: center.lng, lat: center.lat, zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
      });
      map.on("click", (event) => {
        if (!map?.getLayer("meridian-incidents")) return;
        const hit = map.queryRenderedFeatures(event.point, { layers: ["meridian-incidents"] });
        const id = hit[0]?.properties?.id;
        if (id) useNav.getState().openIncident(String(id));
      });
      let hold: number | null = null;
      const arm = (lng: number, lat: number) => {
        if (hold != null) window.clearTimeout(hold);
        hold = window.setTimeout(() => {
          useNav.getState().setPin({ lng, lat });
          useNav.getState().flash("Start pin set. It is a map point, not a GPS fix.");
        }, 550);
      };
      const clear = () => { if (hold != null) window.clearTimeout(hold); hold = null; };
      map.on("mousedown", (event) => { if (event.originalEvent.button === 0) arm(event.lngLat.lng, event.lngLat.lat); });
      map.on("mouseup", clear);
      map.on("mousemove", clear);
      map.on("touchstart", (event) => { if (event.points.length === 1) arm(event.lngLat.lng, event.lngLat.lat); });
      map.on("touchend", clear);
      map.on("touchmove", clear);
      map.on("contextmenu", (event) => {
        event.preventDefault();
        useNav.getState().setPin({ lng: event.lngLat.lng, lat: event.lngLat.lat });
        useNav.getState().flash("Start pin set. It is a map point, not a GPS fix.");
      });
      stops.push(
        onFlyTo((target) => map?.flyTo({ center: [target.lng, target.lat], zoom: target.zoom ?? 15.5, pitch: Math.max(map.getPitch(), 48), duration: 800 })),
        onFitLines((lines) => {
          if (!map) return;
          const bounds = new ml.LngLatBounds();
          for (const line of lines) for (const coord of line) bounds.extend(coord);
          if (bounds.isEmpty()) return;
          const wide = map.getContainer().clientWidth >= 768;
          const height = map.getContainer().clientHeight;
          map.fitBounds(bounds, {
            padding: wide
              ? { top: 80, bottom: 72, left: 430, right: 48 }
              : { top: 112, bottom: Math.round(height * 0.52), left: 28, right: 28 },
            maxZoom: 14.6,
            duration: 700,
          });
        }),
        onResetNorth(() => map?.easeTo({ bearing: 0, duration: 350 })),
        useNav.subscribe((state) => {
          if (!map) return;
          if (state.settings.mapStyle !== applied) {
            applied = state.settings.mapStyle;
            const mine = ++token;
            void buildStyle(state.settings.mapStyle).then((next) => {
              if (!map || mine !== token) return;
              map.setStyle(next as import("maplibre-gl").StyleSpecification);
              map.once("style.load", () => {
                if (!map || mine !== token) return;
                map.resize();
                ensure(ml);
              });
            });
            return;
          }
          paint();
        }),
      );
    })().catch((error: unknown) => {
      useNav.getState().setMapError(error instanceof Error ? error.message : "The map could not start.");
    });

    return () => {
      dead = true;
      stops.forEach((fn) => fn());
      marker?.remove();
      map?.remove();
    };
  }, []);

  return <div ref={host} className="absolute inset-0" role="application" aria-label="Wonder Navigation map" />;
}
