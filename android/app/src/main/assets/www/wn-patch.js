(function(){
  try {
    if (typeof maplibregl === "undefined") return;
    var RASTER_DARK = {
      version: 8, name: "Wonder Dark",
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

    function applyReliableMap(center) {
      var container = document.getElementById("map");
      if (!container) return null;
      try {
        if (window.__wnMap) {
          try { window.__wnMap.remove(); } catch (e) {}
          window.__wnMap = null;
        }
        container.innerHTML = "";
        var m = new maplibregl.Map({
          container: "map",
          style: RASTER_DARK,
          center: center || [28.0473, -26.2041],
          zoom: 14,
          pitch: 48,
          bearing: 0,
          antialias: false,
          failIfMajorPerformanceCaveat: false,
          maxTileCacheSize: 50
        });
        window.__wnMap = m;
        container._wnMap = m;
        m.on("load", function () {
          var st = document.getElementById("status");
          if (st) st.textContent = "";
          var ml = document.getElementById("map-loading");
          if (ml) ml.classList.add("hide");
          try { m.resize(); } catch (e) {}
        });
        return m;
      } catch (e) {
        var st = document.getElementById("status");
        if (st) st.textContent = "Map error";
        return null;
      }
    }

    // Always switch to reliable CARTO dark after short delay (fixes OpenFreeMap blank map)
    setTimeout(function () {
      var center = null;
      try {
        if (window.__wnMap) center = window.__wnMap.getCenter().toArray();
      } catch (e) {}
      applyReliableMap(center);
    }, 1800);

    setTimeout(function () {
      var st = document.getElementById("status");
      var msg = st ? (st.textContent || "") : "";
      if (/tiles unavailable|check internet|Map load/i.test(msg)) {
        applyReliableMap(null);
      }
    }, 5000);
  } catch (e) {}
})();
