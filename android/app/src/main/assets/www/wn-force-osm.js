(function(){
  try {
    // Never use Carto / MapTiler / Mapbox / OpenFreeMap / Stadia — they watermark or demand keys.
    var STYLE = {
      version: 8,
      name: "NovaNav Free Dark",
      sources: {
        esri_dark: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
            "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          ],
          tileSize: 256,
          attribution: 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community (<a href="https://goto.arcgisonline.com/maps/World_Dark_Gray_Base" target="_blank" rel="noopener noreferrer">Esri Dark Gray basemap</a>)',
          maxzoom: 16
        },
        esri_ref: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
          ],
          tileSize: 256,
          maxzoom: 16
        }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0b1526" } },
        { id: "esri_dark", type: "raster", source: "esri_dark", paint: { "raster-opacity": 1 } },
        { id: "esri_ref", type: "raster", source: "esri_ref", paint: { "raster-opacity": 0.95 } }
      ]
    };
    window.__WN_RASTER_DARK = STYLE;
    window.__WN_OSM_DARK = STYLE;
    window.__WN_OPEN_DARK = STYLE;

    // Keep the API credit beside the weather value even when app.js rewrites its text.
    function addWeatherCredit() {
      var w = document.getElementById("weather");
      if (!w || !w.textContent.trim() || w.querySelector("[data-wn-weather-credit]")) return;
      var a = document.createElement("a");
      a.href = "https://open-meteo.com/";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Weather data by Open-Meteo.com";
      a.setAttribute("data-wn-weather-credit", "true");
      w.appendChild(document.createTextNode(" · "));
      w.appendChild(a);
    }
    function watchWeatherCredit() {
      var w = document.getElementById("weather");
      if (!w) { setTimeout(watchWeatherCredit, 250); return; }
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver(addWeatherCredit).observe(w, { childList: true, subtree: true });
      }
      addWeatherCredit();
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", watchWeatherCredit, { once: true });
    } else {
      watchWeatherCredit();
    }

    function hideLoading() {
      var ml = document.getElementById("map-loading");
      if (ml) {
        ml.classList.add("hide");
        ml.style.display = "none";
        ml.style.opacity = "0";
        ml.style.pointerEvents = "none";
      }
    }

    function isBadStyle(style) {
      try {
        var s = typeof style === "string" ? style : JSON.stringify(style || {});
        return /carto|maptiler|mapbox|openfreemap|stadia/i.test(s);
      } catch (e) { return false; }
    }

    // Monkey-patch Map.prototype.setStyle so Settings cannot reintroduce keyed tiles
    if (typeof maplibregl !== "undefined" && maplibregl.Map && maplibregl.Map.prototype && !maplibregl.Map.prototype.__wnSetStylePatched) {
      var originalSetStyle = maplibregl.Map.prototype.setStyle;
      maplibregl.Map.prototype.setStyle = function (style, options) {
        if (isBadStyle(style)) {
          console.warn("[NovaNav] Blocked keyed map style; using free Esri tiles");
          style = STYLE;
        }
        return originalSetStyle.call(this, style, options);
      };
      maplibregl.Map.prototype.__wnSetStylePatched = true;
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
            else if (t.some(function (u) {
              return /carto|maptiler|mapbox|openfreemap|stadia/i.test(String(u));
            })) needs = true;
          });
          if (needs || n === 1 || n === 3 || n === 6) force(m);
          else hideLoading();
          try { m.resize(); } catch (e) {}
        } catch (e) { hideLoading(); }
        if (n > 18) clearInterval(iv);
      }
      if (n > 45) clearInterval(iv);
    }, 350);

    setTimeout(hideLoading, 4000);
    setTimeout(hideLoading, 8000);
  } catch (e) {}
})();
