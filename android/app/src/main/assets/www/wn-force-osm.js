(function(){
  try {
    var STYLE = window.__WN_OSM_DARK || {
      version: 8,
      name: "NovaNav Dark Multi",
      sources: {
        esri_dark: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          ],
          tileSize: 256,
          attribution: "© Esri",
          maxzoom: 16
        },
        carto: {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap © CARTO",
          maxzoom: 19
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0b1526" } },
        { id: "esri_dark", type: "raster", source: "esri_dark", paint: { "raster-opacity": 1 } },
        { id: "carto", type: "raster", source: "carto", paint: { "raster-opacity": 0.85 } }
      ]
    };
    window.__WN_RASTER_DARK = STYLE;
    window.__WN_OSM_DARK = STYLE;
    window.__WN_OPEN_DARK = STYLE;

    function hideLoading() {
      var ml = document.getElementById("map-loading");
      if (ml) {
        ml.classList.add("hide");
        ml.style.display = "none";
        ml.style.opacity = "0";
        ml.style.pointerEvents = "none";
      }
    }

    function force(m) {
      if (!m) return;
      try {
        m.setStyle(STYLE);
        m.resize();
        var c = m.getCenter && m.getCenter();
        if (!c || (Math.abs(c.lng) < 0.05 && Math.abs(c.lat) < 0.05)) {
          m.jumpTo({ center: [28.0473, -26.2041], zoom: 12.2, pitch: 48 });
        }
        hideLoading();
      } catch (e) { hideLoading(); }
    }

    var n = 0;
    var iv = setInterval(function () {
      n++;
      var m = window.__wnMap;
      if (m) {
        try {
          var st = m.getStyle && m.getStyle();
          var src = (st && st.sources) || {};
          var keys = Object.keys(src);
          var needs = !keys.length;
          keys.forEach(function (k) {
            var t = src[k] && src[k].tiles;
            if (!t || !t.length) needs = true;
            else if (t.some(function (u) { return /maptiler|mapbox|openfreemap/i.test(String(u)); })) needs = true;
          });
          if (needs || n === 1 || n === 4) force(m);
          else hideLoading();
          try { m.resize(); } catch (e) {}
        } catch (e) { hideLoading(); }
        if (n > 15) clearInterval(iv);
      }
      if (n > 40) clearInterval(iv);
    }, 400);

    setTimeout(hideLoading, 4000);
    setTimeout(hideLoading, 8000);
  } catch (e) {}
})();
