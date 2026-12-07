(function () {
  try {
    if (typeof maplibregl === "undefined" || maplibregl.__wnWrapped) return;

    var OSM_DARK = {
      version: 8,
      name: "NovaNav Dark",
      sources: {
        osm: {
          type: "raster",
          tiles: [
            "https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap © CARTO",
          maxzoom: 19
        }
      },
      layers: [
        {
          id: "background",
          type: "background",
          paint: { "background-color": "#0a0c12" }
        },
        {
          id: "osm",
          type: "raster",
          source: "osm",
          paint: {
            "raster-opacity": 1,
            "raster-saturation": -0.6,
            "raster-brightness-min": 0.02,
            "raster-brightness-max": 0.88,
            "raster-contrast": 0.2
          }
        }
      ]
    };

    window.__WN_OSM_DARK = OSM_DARK;
    window.__WN_OPEN_DARK = OSM_DARK;
    window.__WN_RASTER_DARK = OSM_DARK;
    maplibregl.__wnWrapped = true;

    var OriginalMap = maplibregl.Map;
    function WonderMap(options) {
      options = options || {};
      options.style = OSM_DARK;
      options.failIfMajorPerformanceCaveat = false;
      options.antialias = true;

      var map = new OriginalMap(options);
      window.__wnMap = map;

      map.once("load", function () {
        var loading = document.getElementById("map-loading");
        if (loading) loading.classList.add("hide");
        var status = document.getElementById("status");
        if (status) status.textContent = "";
        try { map.resize(); } catch (e) {}
        try {
          var c = map.getCenter();
          if (!c || (Math.abs(c.lng) < 0.01 && Math.abs(c.lat) < 0.01)) {
            map.jumpTo({ center: [28.0473, -26.2041], zoom: 12.5, pitch: 55 });
          }
        } catch (e) {}
      });

      map.on("error", function (event) {
        var error = event && event.error;
        if (error) console.warn("[NovaNav] Map error:", error.message || error);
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
      return map;
    }
    WonderMap.prototype = OriginalMap.prototype;
    Object.setPrototypeOf(WonderMap, OriginalMap);
    maplibregl.Map = WonderMap;
  } catch (error) {
    console.error("[NovaNav] Map setup failed:", error);
  }
})();
