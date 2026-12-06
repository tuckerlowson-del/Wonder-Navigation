(function(){
  try {
    var OSM = window.__WN_OSM_DARK || {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: [
            "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap"
        }
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "osm", type: "raster", source: "osm", paint: {
          "raster-saturation": -0.55,
          "raster-brightness-min": 0.02,
          "raster-contrast": 0.18
        }}
      ]
    };

    function forceStyle(m) {
      if (!m) return;
      try {
        m.setStyle(OSM);
        m.resize();
        var ml = document.getElementById("map-loading");
        if (ml) ml.classList.add("hide");
      } catch (e) {}
    }

    var n = 0;
    var iv = setInterval(function () {
      n++;
      var m = window.__wnMap;
      if (m) {
        forceStyle(m);
        if (n > 6) clearInterval(iv);
      }
      if (n > 25) clearInterval(iv);
    }, 600);

    // Also hide loading after a hard timeout so user is never stuck
    setTimeout(function () {
      var ml = document.getElementById("map-loading");
      if (ml) ml.classList.add("hide");
    }, 6000);
  } catch (e) {}
})();
