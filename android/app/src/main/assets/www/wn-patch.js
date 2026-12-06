(function () {
  try {
    if (typeof maplibregl === "undefined") return;

    // Pure free OpenStreetMap dark raster — never needs an API key, always works
    var OSM_DARK = {
      version: 8,
      name: "Wonder Night OSM",
      sources: {
        osm: {
          type: "raster",
          tiles: [
            "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors",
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
            "raster-saturation": -0.55,
            "raster-brightness-min": 0.02,
            "raster-brightness-max": 0.85,
            "raster-contrast": 0.18
          }
        }
      ]
    };

    window.__WN_OSM_DARK = OSM_DARK;
    window.__WN_OPEN_DARK = OSM_DARK;

    if (!maplibregl.__wnWrapped) {
      maplibregl.__wnWrapped = true;
      var OrigMap = maplibregl.Map;

      maplibregl.Map = function (options) {
        options = options || {};
        // Always force our free dark OSM style — no external vector styles that can 404
        options.style = OSM_DARK;
        options.failIfMajorPerformanceCaveat = false;
        options.antialias = true;

        var m = new OrigMap(options);
        window.__wnMap = m;

        try {
          var c = document.getElementById("map");
          if (c) c._wnMap = m;
        } catch (e) {}

        // Lock setStyle so nothing can switch away from free OSM
        var realSetStyle = m.setStyle.bind(m);
        m.setStyle = function (style, opts) {
          // Ignore any request for carto / openfreemap / other keys
          return realSetStyle(OSM_DARK, opts);
        };

        m.on("load", function () {
          try {
            var st = document.getElementById("status");
            if (st) st.textContent = "";
            var ml = document.getElementById("map-loading");
            if (ml) ml.classList.add("hide");
            m.resize();
            // Default to Johannesburg if no GPS yet (South Africa focus)
            if (!window.__wnHasFix) {
              m.jumpTo({ center: [28.0473, -26.2041], zoom: 12, pitch: 55 });
            }
          } catch (e) {}
        });

        m.on("error", function (e) {
          try {
            var msg = (e && e.error && e.error.message) || "";
            console.warn("[WN] map error", msg);
            // Force resize + style again on any tile/style error
            setTimeout(function () {
              try {
                realSetStyle(OSM_DARK);
                m.resize();
              } catch (x) {}
            }, 400);
          } catch (err) {}
        });

        // Keep map size correct on orientation / soft keyboard
        if (typeof ResizeObserver !== "undefined") {
          try {
            var ro = new ResizeObserver(function () {
              try { m.resize(); } catch (e) {}
            });
            var el = document.getElementById("map");
            if (el) ro.observe(el);
          } catch (e) {}
        }

        return m;
      };
      maplibregl.Map.prototype = OrigMap.prototype;
    }

    // Clean any leftover status spam
    setInterval(function () {
      try {
        var st = document.getElementById("status");
        if (st && /Switching map style|API KEY|tiles unavailable|carto/i.test(st.textContent || "")) {
          st.textContent = "";
        }
      } catch (e) {}
    }, 600);
  } catch (e) {
    console.error("[WN] patch failed", e);
  }
})();
