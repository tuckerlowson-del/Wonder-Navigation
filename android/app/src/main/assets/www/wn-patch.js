(function () {
  try {
    if (typeof maplibregl === "undefined") return;

    var RASTER_DARK = {
      version: 8,
      name: "Wonder Dark",
      sources: {
        carto: {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap © CARTO"
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "carto", type: "raster", source: "carto", paint: { "raster-opacity": 1, "raster-saturation": -0.1, "raster-contrast": 0.12 } }
      ]
    };
    window.__WN_RASTER_DARK = RASTER_DARK;

    if (!maplibregl.__wnWrapped) {
      maplibregl.__wnWrapped = true;
      var OrigMap = maplibregl.Map;
      maplibregl.Map = function (options) {
        options = options || {};
        options.style = RASTER_DARK;
        options.failIfMajorPerformanceCaveat = false;
        var m = new OrigMap(options);
        window.__wnMap = m;
        try {
          var c = document.getElementById("map");
          if (c) c._wnMap = m;
        } catch (e) {}

        var realSetStyle = m.setStyle.bind(m);
        m.setStyle = function (style, opts) {
          if (typeof style === "string" && /openfreemap|demotiles|positron|fiord/i.test(style)) {
            style = RASTER_DARK;
          }
          if (style === "dark" || style === "night" || !style) style = RASTER_DARK;
          return realSetStyle(style, opts);
        };

        m.on("load", function () {
          try {
            var st = document.getElementById("status");
            if (st) st.textContent = "";
            var ml = document.getElementById("map-loading");
            if (ml) ml.classList.add("hide");
            m.resize();
          } catch (e) {}
        });

        m.on("error", function (e) {
          try {
            var st = document.getElementById("status");
            if (st && /Switching/i.test(st.textContent || "")) st.textContent = "";
          } catch (err) {}
        });

        return m;
      };
      maplibregl.Map.prototype = OrigMap.prototype;
    }

    setInterval(function () {
      try {
        var st = document.getElementById("status");
        if (st && /Switching map style|Map load issue|tiles unavailable/i.test(st.textContent || "")) {
          st.textContent = "";
        }
      } catch (e) {}
    }, 800);
  } catch (e) {}
})();
