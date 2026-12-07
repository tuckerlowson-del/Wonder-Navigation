(function(){
  try {
    var OSM = window.__WN_OSM_DARK || {
      version: 8,
      name: "NovaNav Dark",
      sources: {
        basemap: {
          type: "raster",
          tiles: [
            "https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap © CARTO",
          maxzoom: 20
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0b1526" } },
        { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": 1 } }
      ]
    };
    window.__WN_RASTER_DARK = OSM;
    window.__WN_OSM_DARK = OSM;
    window.__WN_OPEN_DARK = OSM;

    function hideLoading() {
      var ml = document.getElementById("map-loading");
      if (ml) { ml.classList.add("hide"); ml.style.display = "none"; }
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
          var needs = !keys.length;
          keys.forEach(function (k) {
            var t = src[k] && src[k].tiles;
            if (!t || !t.length) needs = true;
            // Only replace broken paid/key styles — keep carto/OSM
            else if (t.some(function (u) { return /maptiler|mapbox|openfreemap/i.test(String(u)); })) needs = true;
          });
          if (needs || n === 1 || n === 3) forceStyle(m);
          else hideLoading();
        } catch (e) { hideLoading(); }
        if (n > 12) clearInterval(iv);
      }
      if (n > 40) clearInterval(iv);
    }, 400);

    setTimeout(hideLoading, 4500);
    setTimeout(hideLoading, 9000);
  } catch (e) {}
})();
