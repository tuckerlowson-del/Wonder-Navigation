(function(){
  // Last-chance force pure OSM if anything still tries CARTO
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
          attribution: "© OpenStreetMap",
          maxzoom: 19
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "osm", type: "raster", source: "osm", paint: {
          "raster-opacity": 1,
          "raster-saturation": -0.6,
          "raster-brightness-min": 0.02,
          "raster-brightness-max": 0.88,
          "raster-contrast": 0.2
        }}
      ]
    };
    window.__WN_RASTER_DARK = OSM;
    window.__WN_OSM_DARK = OSM;
    window.__WN_OPEN_DARK = OSM;

    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      var m = window.__wnMap;
      if (m) {
        try {
          var st = m.getStyle && m.getStyle();
          var src = st && st.sources || {};
          var hasCarto = Object.keys(src).some(function(k){
            var t = src[k] && src[k].tiles;
            return t && t.some && t.some(function(u){ return /carto/i.test(u); });
          });
          if (hasCarto || tries === 1) {
            m.setStyle(OSM);
            m.resize();
          }
          var ml = document.getElementById("map-loading");
          if (ml) ml.classList.add("hide");
        } catch(e){}
        if (tries > 10) clearInterval(iv);
      }
      if (tries > 30) clearInterval(iv);
    }, 500);
  } catch(e){}
})();
