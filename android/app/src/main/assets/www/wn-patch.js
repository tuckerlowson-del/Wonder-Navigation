(function () {
  try {
    if (typeof maplibregl === "undefined" || maplibregl.__wnWrapped) return;

    // Multi-provider free dark basemap.
    // ESRI is very reliable inside Android WebView; Carto/OSM-DE as extras.
    // ArcGIS tile path is {z}/{y}/{x} (y before x).
    var NOVANAV_DARK = {
      version: 8,
      name: "NovaNav Dark Multi",
      sources: {
        esri_dark: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
            "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          ],
          tileSize: 256,
          attribution: "© Esri",
          maxzoom: 16
        },
        carto: {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap © CARTO",
          maxzoom: 19
        },
        osmde: {
          type: "raster",
          tiles: [
            "https://tile.openstreetmap.de/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap",
          maxzoom: 19
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0b1526" } },
        {
          id: "esri_dark",
          type: "raster",
          source: "esri_dark",
          paint: { "raster-opacity": 1, "raster-brightness-min": 0.05, "raster-contrast": 0.1 }
        },
        {
          id: "carto",
          type: "raster",
          source: "carto",
          paint: { "raster-opacity": 0.85, "raster-saturation": -0.35 }
        }
      ]
    };

    window.__WN_OSM_DARK = NOVANAV_DARK;
    window.__WN_OPEN_DARK = NOVANAV_DARK;
    window.__WN_RASTER_DARK = NOVANAV_DARK;
    maplibregl.__wnWrapped = true;

    var OriginalMap = maplibregl.Map;
    function WonderMap(options) {
      options = options || {};
      options.style = NOVANAV_DARK;
      options.failIfMajorPerformanceCaveat = false;
      options.antialias = true;
      options.maxZoom = 19;
      // Default to Johannesburg until GPS arrives
      if (!options.center) options.center = [28.0473, -26.2041];
      if (options.zoom == null) options.zoom = 12.2;
      if (options.pitch == null) options.pitch = 48;

      var map = new OriginalMap(options);
      window.__wnMap = map;

      function hideLoading() {
        var loading = document.getElementById("map-loading");
        if (loading) {
          loading.classList.add("hide");
          loading.style.display = "none";
          loading.style.opacity = "0";
          loading.style.pointerEvents = "none";
        }
      }

      function ensureVisible() {
        try { map.resize(); } catch (e) {}
        try {
          var c = map.getCenter();
          if (!c || (Math.abs(c.lng) < 0.05 && Math.abs(c.lat) < 0.05)) {
            map.jumpTo({ center: [28.0473, -26.2041], zoom: 12.2, pitch: 48 });
          }
        } catch (e) {}
      }

      map.once("load", function () {
        hideLoading();
        ensureVisible();
        var status = document.getElementById("status");
        if (status) status.textContent = "";
        // Keep resizing for a few seconds while Android layout settles
        var ticks = 0;
        var iv = setInterval(function () {
          ticks++;
          ensureVisible();
          if (ticks > 12) clearInterval(iv);
        }, 350);
      });

      map.on("error", function (event) {
        var error = event && event.error;
        if (error) console.warn("[NovaNav] Map error:", error.message || error);
        // Never leave a blank forever
        hideLoading();
      });

      map.on("data", function (e) {
        if (e && e.dataType === "style") hideLoading();
      });

      if (typeof ResizeObserver !== "undefined") {
        try {
          var observer = new ResizeObserver(function () {
            try { map.resize(); } catch (e) {}
          });
          var container = document.getElementById("map");
          if (container) observer.observe(container);
        } catch (e) {}
      }

      // Hard safety net
      setTimeout(hideLoading, 5000);
      setTimeout(ensureVisible, 800);
      setTimeout(ensureVisible, 2000);

      return map;
    }
    WonderMap.prototype = OriginalMap.prototype;
    Object.setPrototypeOf(WonderMap, OriginalMap);
    maplibregl.Map = WonderMap;
  } catch (error) {
    console.error("[NovaNav] Map setup failed:", error);
  }
})();
