(function(){
  try {
    var OSM = {
      version: 8,
      name: "Wonder Night OSM",
      sources: {
        osm: {
          type: "raster",
          tiles: [
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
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
        { id: "background", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "osm", type: "raster", source: "osm", paint: {
          "raster-opacity": 1,
          "raster-saturation": -0.55,
          "raster-brightness-min": 0.02,
          "raster-brightness-max": 0.9,
          "raster-contrast": 0.18
        }}
      ]
    };
    window.__WN_RASTER_DARK = OSM;
    window.__WN_OSM_DARK = OSM;
    window.__WN_OPEN_DARK = OSM;

    function hideLoading() {
      var ml = document.getElementById("map-loading");
      if (ml) ml.classList.add("hide");
    }

    function forceStyle(m) {
      if (!m) return;
      try {
        m.setStyle(OSM);
        m.resize();
        hideLoading();
      } catch (e) {}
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
          var needsOsm = !keys.length;
          keys.forEach(function (k) {
            var t = src[k] && src[k].tiles;
            if (!t || !t.length) needsOsm = true;
            else if (t.some(function (u) { return /carto|openfreemap|maptiler|mapbox/i.test(String(u)); })) needsOsm = true;
          });
          if (needsOsm || n === 1 || n === 3 || n === 6) forceStyle(m);
          else hideLoading();
        } catch (e) { hideLoading(); }
        if (n > 12) clearInterval(iv);
      }
      if (n > 40) clearInterval(iv);
    }, 400);

    // Never leave the user stuck on LOADING MAP
    setTimeout(hideLoading, 4500);
    setTimeout(hideLoading, 9000);
  } catch (e) {}
})();
