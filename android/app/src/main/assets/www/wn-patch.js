(function () {
  try {
    if (typeof maplibregl === "undefined") return;

    var OPEN_DARK = "https://tiles.openfreemap.org/styles/dark";
    var OSM_RASTER = {
      version: 8,
      name: "OSM Free",
      sources: {
        osm: {
          type: "raster",
          tiles: [
            "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors"
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "osm", type: "raster", source: "osm", paint: { "raster-opacity": 1, "raster-saturation": -0.35, "raster-brightness-min": 0.05, "raster-contrast": 0.1 } }
      ]
    };
    window.__WN_OPEN_DARK = OPEN_DARK;
    window.__WN_OSM_RASTER = OSM_RASTER;

    if (!maplibregl.__wnWrapped) {
      maplibregl.__wnWrapped = true;
      var OrigMap = maplibregl.Map;
      maplibregl.Map = function (options) {
        options = options || {};
        var s = options.style;
        if (!s || (typeof s === "string" && /carto|basemaps\.cartocdn/i.test(String(s)))) {
          options.style = OPEN_DARK;
        }
        if (s === "dark" || s === "night") options.style = OPEN_DARK;
        options.failIfMajorPerformanceCaveat = false;
        var m = new OrigMap(options);
        window.__wnMap = m;
        try {
          var c = document.getElementById("map");
          if (c) c._wnMap = m;
        } catch (e) {}

        var realSetStyle = m.setStyle.bind(m);
        var switched = false;
        m.setStyle = function (style, opts) {
          if (typeof style === "string" && /carto|basemaps\.cartocdn/i.test(style)) {
            style = OPEN_DARK;
          }
          if (style === "dark" || style === "night" || !style) style = OPEN_DARK;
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
            var msg = (e && e.error && e.error.message) || "";
            if (!switched && /style|tile|source|fetch|network/i.test(msg)) {
              switched = true;
              realSetStyle(OSM_RASTER);
              var st = document.getElementById("status");
              if (st) st.textContent = "";
            }
          } catch (err) {}
        });

        return m;
      };
      maplibregl.Map.prototype = OrigMap.prototype;
    }

    setInterval(function () {
      try {
        var st = document.getElementById("status");
        if (st && /Switching map style|API KEY|tiles unavailable/i.test(st.textContent || "")) {
          st.textContent = "";
        }
      } catch (e) {}
    }, 800);
  } catch (e) {}
})();
