(function () {
  try {
    // Always load the Waze-inspired overhaul stylesheet (ships in APK assets)
    if (!document.querySelector('link[href="wn-waze-ui.css"]')) {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "wn-waze-ui.css";
      document.head.appendChild(link);
    }

    // Soften heavy vignette so tiles remain visible
    var vig = document.getElementById("map-vignette");
    if (vig) {
      vig.style.opacity = "0.18";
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

    // Preserve the app-selected country (if known), real names and GPS viewbox
    var originalFetch = window.fetch;
    if (typeof originalFetch === "function" && !window.__wnFetchPatched) {
      window.__wnFetchPatched = true;
      window.fetch = function (input, init) {
        try {
          var url = String(input || "");
          if (/nominatim\.openstreetmap\.org\/search/i.test(url)) {
            var fix = window.__wnFix || window.fix || null;
            // No country parameter is intentional until GPS reverse geocoding succeeds.
            // Never fall back to a hard-coded country when location is unavailable.
            if (!/[?&]namedetails=/i.test(url)) {
              url += "&namedetails=1&extratags=1&addressdetails=1";
            }
            if (fix && Number.isFinite(+fix.lat) && Number.isFinite(+fix.lng) && !/[?&]viewbox=/i.test(url)) {
              var d = 0.35;
              var west = +fix.lng - d, east = +fix.lng + d, south = +fix.lat - d, north = +fix.lat + d;
              url += "&viewbox=" + west + "," + north + "," + east + "," + south + "&bounded=0";
            }
            input = url;
          }
        } catch (e) {}
        return originalFetch.call(this, input, init);
      };
    }

    // Mirror GPS fix for search bias
    var observeFix = setInterval(function () {
      try {
        if (typeof window.fix !== "undefined" && window.fix) window.__wnFix = window.fix;
      } catch (e) {}
    }, 2000);
    setTimeout(function () { clearInterval(observeFix); }, 120000);

    // Fallback inline HUD rules if CSS file fails to load
    var style = document.createElement("style");
    style.textContent = [
      ".bottom{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:22!important;padding:0 12px calc(12px + env(safe-area-inset-bottom))!important;display:flex!important;flex-direction:column!important;gap:9px!important;pointer-events:none;}",
      ".bottom > *{pointer-events:auto;}",
      ".bottom .search,#form.search{order:3;background:rgba(255,255,255,0.97)!important;border-radius:28px!important;min-height:56px!important;box-shadow:0 12px 32px rgba(0,0,0,.35)!important;border:0!important;}",
      ".bottom .search input,#q{color:#0b1526!important;font-size:16px!important;}",
      ".bottom .search input::placeholder{color:#7a8fa5!important;}",
      ".bottom .search .go{background:linear-gradient(145deg,#00E0FF,#1B8FFF)!important;color:#041018!important;border-radius:50%!important;width:44px!important;height:44px!important;}",
      ".cats{order:2;gap:8px!important;}",
      ".cats button{background:rgba(255,255,255,0.96)!important;color:#0b1526!important;border:0!important;border-radius:999px!important;font-weight:700!important;min-height:40px!important;box-shadow:0 4px 14px rgba(0,0,0,.22)!important;}",
      ".cats button.active,.cats button:active{background:#00D4FF!important;color:#041018!important;}",
      "#hits,#routes{order:1;max-height:36vh;}",
      "#hud .tools .tool{width:48px!important;height:48px!important;border-radius:50%!important;}",
      "#map-loading.hide{display:none!important;opacity:0!important;pointer-events:none!important;}"
    ].join("\n");
    document.head.appendChild(style);
  } catch (e) {
    console.warn("[NovaNav search/hud]", e);
  }
})();
