(function () {
  "use strict";
  var DARK_STYLE = {
    version: 8,
    name: "NovaNav Dark",
    sources: {
      basemap: {
        type: "raster",
        tiles: [
          "https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
          "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
          "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
          "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        ],
        tileSize: 256,
        attribution: "© OpenStreetMap © CARTO",
        maxzoom: 20
      }
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#0b1526" } },
      {
        id: "basemap",
        type: "raster",
        source: "basemap",
        paint: { "raster-opacity": 1, "raster-saturation": -0.15, "raster-brightness-min": 0.05, "raster-contrast": 0.1 }
      }
    ]
  };
  window.__WN_OSM_DARK = DARK_STYLE;
  window.__WN_RASTER_DARK = DARK_STYLE;
  window.__WN_OPEN_DARK = DARK_STYLE;

  function hideLoading() {
    var ml = document.getElementById("map-loading");
    if (ml) {
      ml.classList.add("hide");
      ml.style.display = "none";
    }
  }

  function ensureMapSize() {
    var el = document.getElementById("map");
    if (!el) return;
    el.style.position = "absolute";
    el.style.inset = "0";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.zIndex = "1";
    el.style.background = "#0b1526";
  }

  function applyStyle(map) {
    if (!map) return;
    try { map.setStyle(DARK_STYLE); } catch (e) {}
    try { map.resize(); } catch (e) {}
    try {
      var c = map.getCenter && map.getCenter();
      if (!c || (Math.abs(c.lng) < 0.05 && Math.abs(c.lat) < 0.05)) {
        map.jumpTo({ center: [28.0473, -26.2041], zoom: 12.2, pitch: 45, bearing: 0 });
      }
    } catch (e) {}
    hideLoading();
  }

  function createFallbackMap() {
    if (typeof maplibregl === "undefined") return null;
    if (window.__wnMap) return window.__wnMap;
    ensureMapSize();
    try {
      var map = new maplibregl.Map({
        container: "map",
        style: DARK_STYLE,
        center: [28.0473, -26.2041],
        zoom: 12.2,
        pitch: 45,
        antialias: true,
        failIfMajorPerformanceCaveat: false
      });
      window.__wnMap = map;
      map.on("load", function () {
        hideLoading();
        try { map.resize(); } catch (e) {}
      });
      map.on("error", function (ev) {
        console.warn("[NovaNav] map error", ev && ev.error);
      });
      setTimeout(hideLoading, 2500);
      return map;
    } catch (e) {
      console.warn("[NovaNav] fallback map create failed", e);
      return null;
    }
  }

  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    ensureMapSize();
    if (typeof maplibregl === "undefined") {
      if (tries > 40) {
        clearInterval(iv);
        hideLoading();
        var st = document.getElementById("status");
        if (st) st.textContent = "Map engine missing — reinstall the latest APK.";
      }
      return;
    }
    var m = window.__wnMap;
    if (!m) m = createFallbackMap();
    if (m) {
      applyStyle(m);
      if (tries > 4) clearInterval(iv);
    }
    if (tries > 30) {
      clearInterval(iv);
      hideLoading();
    }
  }, 400);

  setTimeout(hideLoading, 5000);
  setTimeout(hideLoading, 10000);

  var r = 0;
  var rv = setInterval(function () {
    r++;
    try { if (window.__wnMap) window.__wnMap.resize(); } catch (e) {}
    if (r > 20) clearInterval(rv);
  }, 500);
})();
