(function(){
  try {
    var OPEN = "https://tiles.openfreemap.org/styles/dark";
    var OSM = {
      version: 8,
      sources: { osm: { type: "raster", tiles: [
        "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
      ], tileSize: 256, attribution: "© OpenStreetMap" } },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#0a0c12" } },
        { id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.35 } }
      ]
    };
    function applyFree(m) {
      if (!m) return;
      try {
        var st = m.getStyle && m.getStyle();
        var src = st && st.sources || {};
        var hasCarto = Object.keys(src).some(function(k){
          var t = src[k] && src[k].tiles;
          return t && t.some && t.some(function(u){ return /carto/i.test(u); });
        });
        if (hasCarto || !st) {
          m.setStyle(OPEN);
        }
      } catch(e) {
        try { m.setStyle(OPEN); } catch(x) {}
      }
    }
    var n = 0;
    var iv = setInterval(function(){
      n++;
      var m = window.__wnMap;
      if (m) { applyFree(m); if (n > 8) clearInterval(iv); }
      if (n > 20) clearInterval(iv);
    }, 700);
  } catch(e) {}
})();
