(function(){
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
        { id: "carto", type: "raster", source: "carto", paint: { "raster-opacity": 1, "raster-saturation": -0.12, "raster-contrast": 0.15 } }
      ]
    };
    window.__WN_RASTER_DARK = RASTER_DARK;

    if (!maplibregl.__wnWrapped) {
      maplibregl.__wnWrapped = true;
      var OrigMap = maplibregl.Map;
      maplibregl.Map = function (options) {
        options = options || {};
        var s = options.style;
        if (!s || (typeof s === "string" && /openfreemap|demotiles/i.test(s))) {
          options.style = RASTER_DARK;
        }
        if (s === "dark" || s === "night") options.style = RASTER_DARK;
        var m = new OrigMap(options);
        window.__wnMap = m;
        try {
          var c = document.getElementById("map");
          if (c) c._wnMap = m;
        } catch (e) {}
        m.on("load", function () {
          var st = document.getElementById("status");
          if (st) st.textContent = "";
          var ml = document.getElementById("map-loading");
          if (ml) ml.classList.add("hide");
        });
        return m;
      };
      maplibregl.Map.prototype = OrigMap.prototype;
    }

    function recover() {
      var m = window.__wnMap;
      if (!m) return;
      try {
        m.setStyle(RASTER_DARK);
        var st = document.getElementById("status");
        if (st) st.textContent = "";
      } catch (e) {}
    }

    setTimeout(recover, 2000);
    setTimeout(function () {
      var st = document.getElementById("status");
      if (st && /tiles unavailable|check internet/i.test(st.textContent || "")) recover();
    }, 4500);
  } catch (e) {}
})();
