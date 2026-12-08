(function () {
  "use strict";
  try {
    var cfg = window.__NOVANAV_CFG || {};
    var saveSettings = window.__NOVANAV_SAVE_SETTINGS || function () {
      try { localStorage.setItem("wn_settings", JSON.stringify(cfg)); } catch (error) { console.warn("[NovaNav] Could not save fuel settings", error); }
    };

    function renderFuelEstimate() {
      var sum = document.getElementById("routeSum");
      if (!sum) return;
      var current = sum.textContent || "";
      var base = current.replace(/\s·\s~R[\d,.]+\s+fuel$/i, "");
      var session = window.__wnSession;
      if (!session) {
        if (sum.textContent !== base) sum.textContent = base;
        return;
      }
      if (!base || /preparing navigation|\.\.\.|…/i.test(base) || !Number.isFinite(Number(session.distance)) || Number(session.distance) <= 0) return;
      var km = Number(session.distance) / 1000;
      var litres = km * (Math.max(3, Math.min(30, Number(cfg.fuelConsumption) || 8)) / 100);
      var cost = litres * Math.max(1, Math.min(80, Number(cfg.fuelPriceZar) || 24.5));
      var next = base + " · ~R" + cost.toFixed(0) + " fuel";
      if (sum.textContent !== next) sum.textContent = next;
    }
    window.__NOVANAV_FUEL_REFRESH = renderFuelEstimate;

    function updateDiagnostics() {
      var node = document.getElementById("diagInfo");
      if (!node) return;
      var tag = (document.querySelector(".build-tag") || {}).textContent || "DEV BUILD";
      var map = window.__wnMap;
      var mapState = map && typeof map.isStyleLoaded === "function" && map.isStyleLoaded() ? "map ready" : "map loading";
      var provider = window.__NOVANAV_MAP_PROVIDER_INFO;
      var version = window.WonderNative && window.WonderNative.appVersion ? window.WonderNative.appVersion() : "web preview";
      var searchState = window.__NOVANAV_SEARCH_STATUS || "not started";
      var routeState = window.__NOVANAV_ROUTE_STATUS || "not started";
      node.textContent = version + " · MapLibre " + (typeof maplibregl !== "undefined" ? "loaded" : "missing") +
        " · " + mapState + " · Search " + searchState + " · OSRM " + routeState +
        " · " + (provider ? provider.vector : "map provider unavailable") +
        (window.__NOVANAV_LAST_MAP_ERROR ? " · Map error recorded" : "");
    }

    function wire() {
      var fc = document.getElementById("fuelConsumption");
      var fp = document.getElementById("fuelPriceZar");
      if (fc) {
        fc.value = String(Number(cfg.fuelConsumption) || 8);
        fc.onchange = function () {
          cfg.fuelConsumption = Math.max(3, Math.min(30, Number(fc.value) || 8));
          fc.value = String(cfg.fuelConsumption);
          saveSettings();
          renderFuelEstimate();
        };
      }
      if (fp) {
        fp.value = String(Number(cfg.fuelPriceZar) || 24.5);
        fp.onchange = function () {
          cfg.fuelPriceZar = Math.max(1, Math.min(80, Number(fp.value) || 24.5));
          fp.value = String(cfg.fuelPriceZar);
          saveSettings();
          renderFuelEstimate();
        };
      }
      updateDiagnostics();
      var map = window.__wnMap;
      if (map && !map.__novanavDiagBound) {
        map.__novanavDiagBound = true;
        map.on("load", updateDiagnostics);
        map.on("style.load", updateDiagnostics);
      }
      renderFuelEstimate();
      var sum = document.getElementById("routeSum");
      if (sum && window.MutationObserver && !sum.__novanavFuelObserver) {
        sum.__novanavFuelObserver = new MutationObserver(renderFuelEstimate);
        sum.__novanavFuelObserver.observe(sum, { childList: true, characterData: true, subtree: true });
      }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire, { once: true });
    else wire();
  } catch (error) {
    console.warn("[NovaNav features]", error);
  }
})();
