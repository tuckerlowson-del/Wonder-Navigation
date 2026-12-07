(function () {
  // Search accuracy helpers for NovaNav — GPS bias, SA default, name cleanup
  try {
    // Soften heavy vignette so tiles remain visible
    var vig = document.getElementById("map-vignette");
    if (vig) {
      vig.style.opacity = "0.22";
      vig.style.background = "linear-gradient(to bottom, rgba(3,9,17,.18), transparent 18%, transparent 75%, rgba(3,9,17,.28))";
    }

    // Ensure map canvas parent is sized
    var mapEl = document.getElementById("map");
    if (mapEl) {
      mapEl.style.position = "absolute";
      mapEl.style.inset = "0";
      mapEl.style.zIndex = "1";
      mapEl.style.width = "100%";
      mapEl.style.height = "100%";
    }

    // Patch Nominatim fetch to always prefer nearby results when GPS known
    var originalFetch = window.fetch;
    if (typeof originalFetch === "function" && !window.__wnFetchPatched) {
      window.__wnFetchPatched = true;
      window.fetch = function (input, init) {
        try {
          var url = String(input || "");
          if (/nominatim\.openstreetmap\.org\/search/i.test(url)) {
            var fix = window.__wnFix || null;
            // Prefer South Africa unless user already forced countrycodes
            if (!/[?&]countrycodes=/i.test(url)) {
              url += (url.indexOf("?") >= 0 ? "&" : "?") + "countrycodes=za";
            }
            if (!/[?&]namedetails=/i.test(url)) {
              url += "&namedetails=1&extratags=1&addressdetails=1";
            }
            if (fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lng) && !/[?&]viewbox=/i.test(url)) {
              var d = 0.35; // ~35–40 km box
              var west = fix.lng - d, east = fix.lng + d, south = fix.lat - d, north = fix.lat + d;
              url += "&viewbox=" + west + "," + north + "," + east + "," + south + "&bounded=0";
            }
            input = url;
          }
        } catch (e) {}
        return originalFetch.call(this, input, init);
      };
    }

    // Expose last GPS for bias
    var observeFix = setInterval(function () {
      try {
        if (window.__wnMap && typeof navigator !== "undefined" && navigator.geolocation) {
          /* app.js already tracks fix; mirror if present */
        }
        // Mirror from common globals used by app.js
        if (typeof window.fix !== "undefined" && window.fix) window.__wnFix = window.fix;
      } catch (e) {}
    }, 2000);
    setTimeout(function () { clearInterval(observeFix); }, 120000);

    // Waze-like bottom stack: keep search/chips anchored bottom
    var style = document.createElement("style");
    style.textContent = [
      ".bottom{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:12!important;padding:0 12px calc(12px + env(safe-area-inset-bottom))!important;display:flex!important;flex-direction:column!important;gap:8px!important;pointer-events:none;}",
      ".bottom > *{pointer-events:auto;}",
      ".bottom .search{order:3;background:rgba(255,255,255,0.96)!important;border-radius:28px!important;min-height:54px!important;box-shadow:0 10px 28px rgba(0,0,0,.35)!important;}",
      ".bottom .search input{color:#0b1526!important;font-size:15px!important;}",
      ".bottom .search input::placeholder{color:#6b7c90!important;}",
      ".bottom .search .go{background:linear-gradient(145deg,#5ee4ff,#2b8cff)!important;color:#041018!important;border-radius:50%!important;width:44px!important;height:44px!important;}",
      ".cats{order:2;gap:8px!important;}",
      ".cats button{background:rgba(255,255,255,0.94)!important;color:#0b1526!important;border:0!important;border-radius:999px!important;font-weight:650!important;min-height:38px!important;box-shadow:0 4px 14px rgba(0,0,0,.2)!important;}",
      ".cats button.active,.cats button:active{background:#2bd6ff!important;color:#041018!important;}",
      "#hits,#routes{order:1;max-height:36vh;}",
      "#hud .tools .tool{width:46px!important;height:46px!important;border-radius:50%!important;}",
      "#map-loading.hide{display:none!important;opacity:0!important;pointer-events:none!important;}"
    ].join("\n");
    document.head.appendChild(style);
  } catch (e) {
    console.warn("[NovaNav search/hud]", e);
  }
})();
