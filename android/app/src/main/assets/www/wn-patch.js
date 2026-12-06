(function () {
  try {
    if (typeof maplibregl === "undefined" || maplibregl.__wnWrapped) return;

    // Use the same CARTO dark raster style as the main app. Do not call
    // setStyle() in response to tile errors: doing so reloads every tile and
    // can leave the map permanently blank on slower mobile connections.
    var DARK_STYLE = {
      version: 8,
      name: "Wonder Night",
      sources: {
        carto: {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors © CARTO",
          maxzoom: 20
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#101a28" } },
        { id: "carto-dark", type: "raster", source: "carto" }
      ]
    };

    window.__WN_OSM_DARK = DARK_STYLE;
    window.__WN_OPEN_DARK = DARK_STYLE;
    maplibregl.__wnWrapped = true;

    var OriginalMap = maplibregl.Map;
    function WonderMap(options) {
      options = options || {};
      options.style = DARK_STYLE;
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
      });

      // Report tile errors without resetting the style. MapLibre retries
      // transient requests itself; repeated setStyle() calls prevent tiles
      // from ever finishing on mobile networks.
      map.on("error", function (event) {
        var error = event && event.error;
        if (error) console.warn("[Wonder Navigation] Map tile/style error:", error.message || error);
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
    console.error("[Wonder Navigation] Map setup failed:", error);
  }
})();
