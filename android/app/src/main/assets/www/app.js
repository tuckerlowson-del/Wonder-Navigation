(function () {
  const OSRM = "https://router.project-osrm.org";
  const NOM = "https://nominatim.openstreetmap.org";
  // All map styles are registered once by wn-map-provider.js.
  const STYLES = window.__NOVANAV_MAP_STYLES || {};
  const DARK_STYLE = STYLES.dark || "https://tiles.openfreemap.org/styles/fiord";
  function readStored(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || "null");
      return value == null ? fallback : value;
    } catch (e) {
      console.warn("[Wonder Navigation] Ignoring invalid saved data:", key, e);
      return fallback;
    }
  }
  const S = readStored("wn_settings", {});
  const favs = readStored("wn_favs", []);
  const recents = readStored("wn_recents", []);
  const tripHistory = readStored("wn_trip_history", []);
  const locationTimeline = readStored("wn_location_timeline", []);
  const storedPlannedStops = readStored("wn_planned_stops", []);
  const plannedStops = Array.isArray(storedPlannedStops) ? storedPlannedStops.filter(function (stop) {
    return stop && Number.isFinite(Number(stop.lat)) && Number.isFinite(Number(stop.lng != null ? stop.lng : stop.lon));
  }).slice(0, 8) : [];
  let savedHome = readStored("wn_home", null);
  let savedWork = readStored("wn_work", null);
  const cfg = {
    mapStyle: S.mapStyle || "dark", routeColor: S.routeColor || "#f0c35c",
    accentColor: S.accentColor || "#e8b84a", units: S.units || "km",
    voiceOn: S.voiceOn !== false, soundsOn: S.soundsOn !== false,
    voiceRate: S.voiceRate || 1, voiceURI: S.voiceURI || "", markerStyle: S.markerStyle || "arrow",
    locationHistoryOn: S.locationHistoryOn !== false,
    pitch: S.pitch != null ? S.pitch : 58, autoNight: S.autoNight !== false, tut: S.tut !== false,
    buildings3d: S.buildings3d !== false, buildingLabels: S.buildingLabels !== false,
    speedWarningOn: S.speedWarningOn !== false, speedWarningSound: S.speedWarningSound !== false,
    speedWarningVibration: S.speedWarningVibration !== false, speedWarningThreshold: Number(S.speedWarningThreshold) || 6,
    vehicleProfile: S.vehicleProfile || "car",
    fuelConsumption: Number(S.fuelConsumption) || 8,
    fuelPriceZar: Number(S.fuelPriceZar) || 24.5,
    searchRadiusKm: Number(S.searchRadiusKm) || 3
  };
  const save = () => { try { localStorage.setItem("wn_settings", JSON.stringify(cfg)); } catch (e) { console.warn("[Wonder Navigation] Settings could not be saved", e); } };
  const saveFavs = () => { try { localStorage.setItem("wn_favs", JSON.stringify(favs)); } catch (e) { console.warn("[Wonder Navigation] Favourites could not be saved", e); } };
  const saveRecents = () => { try { localStorage.setItem("wn_recents", JSON.stringify(recents.slice(0, 30))); } catch (e) {} };
  const saveTrips = () => { try { localStorage.setItem("wn_trip_history", JSON.stringify(tripHistory.slice(0, 50))); } catch (e) {} };
  const saveTimeline = () => { try { localStorage.setItem("wn_location_timeline", JSON.stringify(locationTimeline.slice(-500))); } catch (e) {} };
  const saveHomeWork = () => { try { localStorage.setItem("wn_home", JSON.stringify(savedHome)); localStorage.setItem("wn_work", JSON.stringify(savedWork)); } catch (e) {} };
  const savePlannedStops = () => { try { localStorage.setItem("wn_planned_stops", JSON.stringify(plannedStops.slice(0, 8))); } catch (e) {} };
  const el = (id) => document.getElementById(id);
  function bind(id, event, fn) { var n = el(id); if (n) n[event] = fn; }
  const status = (m) => { const s = el("status"); if (s) s.textContent = m || ""; };
  var networkStatusTimer = null;
  function updateNetworkStatus(restored) {
    var node = el("networkStatus");
    if (!node) return;
    if (!navigator.onLine) {
      if (networkStatusTimer) clearTimeout(networkStatusTimer);
      node.textContent = "Offline — saved places remain available on this device. New map tiles, search and routes need internet.";
      node.hidden = false;
    } else if (restored) {
      node.textContent = "Connection restored";
      node.hidden = false;
      if (networkStatusTimer) clearTimeout(networkStatusTimer);
      networkStatusTimer = setTimeout(function () { node.hidden = true; }, 3500);
    } else {
      node.hidden = true;
    }
  }
  window.addEventListener("offline", function () { updateNetworkStatus(false); });
  window.addEventListener("online", function () { updateNetworkStatus(true); });
  updateNetworkStatus(false);
  let map, marker, follow = true, use3d = true, fix = null, session = null, lastSpoken = "", currentDetail = null, audioCtx = null, lastSfxAt = 0;
  let routeRequestId = 0, activeRouteController = null, guidanceUnavailable = false;
  let latestFixAccuracy = Infinity, latestFixAt = 0;
  const MAX_GUIDANCE_ACCURACY_METERS = 35, MAX_GUIDANCE_FIX_AGE_MS = 8000;
  let locationWatchId = null;
  let userCountry = "za";
  let detailImageToken = 0;
  let searchRequestId = 0;
  let searchAbortController = null;
  function searchSignal(timeoutMs) {
    var timeout = AbortSignal.timeout(timeoutMs);
    if (!searchAbortController) return timeout;
    return typeof AbortSignal.any === "function"
      ? AbortSignal.any([searchAbortController.signal, timeout])
      : searchAbortController.signal;
  }
  function applyAccent() {
    document.documentElement.style.setProperty("--accent", cfg.accentColor);
    document.documentElement.style.setProperty("--route", cfg.routeColor);
  }
  applyAccent();
  function sfx(kind) {
    lastSfxAt = Date.now();
    if (!cfg.soundsOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var ctx = audioCtx, now = ctx.currentTime;
      function tone(f, t, d, type, g) {
        var o = ctx.createOscillator(), gn = ctx.createGain();
        o.type = type || "sine"; o.frequency.value = f; gn.gain.value = 0.0001;
        o.connect(gn); gn.connect(ctx.destination);
        var t0 = now + t;
        gn.gain.linearRampToValueAtTime(g || 0.18, t0 + 0.01);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.start(t0); o.stop(t0 + d + 0.02);
      }
      if (kind === "tap") tone(520, 0, 0.05, "sine", 0.08);
      else if (kind === "search") { tone(440, 0, 0.06); tone(660, 0.07, 0.07); }
      else if (kind === "navstart") { tone(392, 0, 0.12); tone(523, 0.12, 0.12); tone(659, 0.24, 0.18); tone(784, 0.4, 0.22); }
      else if (kind === "arrive") { tone(784, 0, 0.15); tone(988, 0.15, 0.2); tone(1175, 0.32, 0.25); }
      else if (kind === "turn") { tone(600, 0, 0.08); tone(750, 0.08, 0.1); }
      else if (kind === "error") { tone(220, 0, 0.12, "square", 0.1); }
      else if (kind === "ok") { tone(660, 0, 0.06); tone(880, 0.07, 0.08); }
      else tone(500, 0, 0.05);
    } catch (e) {}
  }
  function unlockAudioAndVoice() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
  }
  ["touchstart", "click", "pointerdown"].forEach(function (ev) {
    document.body.addEventListener(ev, function () { unlockAudioAndVoice(); }, { passive: true, once: true });
  });
  function pickFemaleVoice() {
    try {
      if (!window.speechSynthesis) return null;
      var voices = speechSynthesis.getVoices() || [];
      var prefer = [/female/i, /woman/i, /zira/i, /samantha/i, /karen/i];
      for (var i = 0; i < prefer.length; i++) {
        var v = voices.find(function (x) { return prefer[i].test(x.name); });
        if (v) return v;
      }
      return voices.filter(function (v) { return /en/i.test(v.lang); })[0] || voices[0];
    } catch (e) { return null; }
  }
  function playFordDoorChime() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 4500);
      try {
        if (window.__WN_SOUNDS && window.__WN_SOUNDS.intro) {
          var a = new Audio(window.__WN_SOUNDS.intro);
          a.onended = finish; a.onerror = finish;
          a.play().catch(finish);
          return;
        }
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();
        var ctx = audioCtx, now = ctx.currentTime;
        [{ f: 784, t: 0, d: 0.18 }, { f: 784, t: 0.9, d: 0.16 }, { f: 880, t: 2.0, d: 0.18 }, { f: 988, t: 3.1, d: 0.22 }].forEach(function (tn) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = tn.f; g.gain.value = 0.0001;
          o.connect(g); g.connect(ctx.destination);
          var t0 = now + tn.t;
          g.gain.linearRampToValueAtTime(0.28, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + tn.d);
          o.start(t0); o.stop(t0 + tn.d + 0.03);
        });
      } catch (e) { finish(); }
    });
  }
  function speakWonder() {
    if (!cfg.voiceOn) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 2500);
      try {
        if (window.WonderNative && window.WonderNative.speak) { window.WonderNative.speak("NovaNav", cfg.voiceURI || "", 0.92); setTimeout(finish, 1200); return; }
        if (!window.speechSynthesis) { finish(); return; }
        var u = new SpeechSynthesisUtterance("NovaNav");
        u.rate = 0.92; u.pitch = 1.05;
        var v = pickFemaleVoice(); if (v) u.voice = v;
        u.onend = finish; u.onerror = finish;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) { finish(); }
    });
  }
  function hideSplash() {
    try { if (window.__wnKillSplash) window.__wnKillSplash(); } catch (e) {}
    var splash = el("splash");
    if (!splash) return;
    splash.classList.add("hide");
    setTimeout(function () { try { splash.remove(); } catch (e) {} }, 700);
  }
  async function runStartupSequence() {
    setTimeout(hideSplash, 4800);
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
    if (cfg.soundsOn) { try { await playFordDoorChime(); } catch (e) {} }
    if (cfg.voiceOn) { try { await speakWonder(); } catch (e) {} }
    hideSplash();
  }
  const TUTOR = [
    { t: "Welcome to NovaNav", p: "Cinematic night HUD, live guidance, business search, and full customisation." },
    { t: "Search & businesses", p: "Type any place or tap a category. Results show as cards. Tap Navigate." },
    { t: "Drive mode", p: "Glowing route, next-turn banner, journey progress, speed, and spoken guidance." },
    { t: "Make it yours", p: "Settings: colours, 3D pitch, units, voices, sounds." }
  ];
  let step = 0;
  function renderTutor() {
    const d = TUTOR[step];
    var tutor = el("tutor"); if (!tutor) return;
    tutor.innerHTML = '<div class="dots">' + TUTOR.map(function (_, i) {
      return '<i class="' + (i === step ? "on" : "") + '"></i>';
    }).join("") + '</div><h1>' + d.t + '</h1><p>' + d.p + '</p><button class="btn btn-accent" id="tutorNext" style="width:100%">' + (step < TUTOR.length - 1 ? "Next" : "Start exploring") + "</button>";
    var next = el("tutorNext");
    if (next) next.onclick = function () {
      sfx("tap"); step++;
      if (step >= TUTOR.length) { var ov = el("overlay"); if (ov) ov.classList.remove("show"); cfg.tut = false; save(); }
      else renderTutor();
    };
  }
  var ov = el("overlay");
  if (cfg.tut) { if (ov) ov.classList.add("show"); renderTutor(); }
  else if (ov) ov.classList.remove("show");
  function fmtDist(m) {
    if (m == null) return "";
    if (cfg.units === "mi") { var mi = m / 1609.34; return mi < 0.1 ? Math.round(m * 3.281) + " ft" : mi.toFixed(mi < 10 ? 1 : 0) + " mi"; }
    return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
  }
  function fmtDur(s) {
    if (s == null) return "";
    var m = Math.round(s / 60);
    return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
  }
  function speak(text, dedupeKey) {
    var key = dedupeKey || text;
    if (!cfg.voiceOn || !text || key === lastSpoken) return;
    lastSpoken = key;
    try {
      if (window.WonderNative && window.WonderNative.speak) { window.WonderNative.speak(text, cfg.voiceURI || "", cfg.voiceRate); return; }
      if (!window.speechSynthesis) return;
      var u = new SpeechSynthesisUtterance(text); u.rate = cfg.voiceRate;
      var voices = speechSynthesis.getVoices();
      var v = voices.find(function (x) { return x.voiceURI === cfg.voiceURI; }) || pickFemaleVoice() || voices[0];
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  function cancelSpeech() {
    lastSpoken = "";
    try { if (window.WonderNative && window.WonderNative.stopSpeech) window.WonderNative.stopSpeech(); } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  }
  function syncVoiceButton() {
    var button = el("btnVoice");
    if (!button) return;
    var label = cfg.voiceOn ? "Voice guidance on" : "Voice guidance muted";
    button.setAttribute("aria-pressed", cfg.voiceOn ? "true" : "false");
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  function setGuidanceUnavailable(message) {
    if (!guidanceUnavailable) cancelSpeech();
    guidanceUnavailable = true;
    var card = el("maneuver"), text = el("maneuverText"), distance = el("maneuverDist"), icon = el("maneuverIcon");
    if (card) card.setAttribute("data-guidance-unavailable", "true");
    if (text && text.textContent !== message) text.textContent = message;
    if (distance) distance.textContent = "";
    if (icon) icon.textContent = "…";
  }
  function clearGuidanceUnavailable() {
    guidanceUnavailable = false;
    var card = el("maneuver");
    if (card) card.removeAttribute("data-guidance-unavailable");
  }
  function isReliableGuidanceFix(candidate, now) {
    var currentTime = now == null ? Date.now() : now;
    return !!candidate && Number.isFinite(Number(candidate.acc)) && Number(candidate.acc) <= MAX_GUIDANCE_ACCURACY_METERS &&
      Number.isFinite(Number(candidate.at)) && currentTime - Number(candidate.at) <= MAX_GUIDANCE_FIX_AGE_MS &&
      latestFixAccuracy <= MAX_GUIDANCE_ACCURACY_METERS && currentTime - latestFixAt <= MAX_GUIDANCE_FIX_AGE_MS;
  }
  function distanceToRouteMeters(lng, lat, coordinates) {
    if (!Array.isArray(coordinates) || !coordinates.length) return Infinity;
    if (coordinates.length === 1) return metersBetween(lng, lat, coordinates[0][0], coordinates[0][1]);
    var stride = Math.max(1, Math.ceil((coordinates.length - 1) / 500));
    var best = Infinity, latitudeScale = 110540, longitudeScale = 111320 * Math.cos(Number(lat) * Math.PI / 180);
    for (var i = 0; i < coordinates.length - 1; i += stride) {
      var a = coordinates[i], b = coordinates[Math.min(coordinates.length - 1, i + stride)];
      if (!Array.isArray(a) || !Array.isArray(b)) continue;
      var ax = (Number(a[0]) - lng) * longitudeScale, ay = (Number(a[1]) - lat) * latitudeScale;
      var bx = (Number(b[0]) - lng) * longitudeScale, by = (Number(b[1]) - lat) * latitudeScale;
      var dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy;
      var fraction = lengthSquared ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared)) : 0;
      var projectedLng = Number(a[0]) + fraction * (Number(b[0]) - Number(a[0]));
      var projectedLat = Number(a[1]) + fraction * (Number(b[1]) - Number(a[1]));
      best = Math.min(best, metersBetween(lng, lat, projectedLng, projectedLat));
    }
    return best;
  }
  function fillVoices() {
    var sel = el("voiceSel"); if (!sel) return;
    try {
      var keep = sel.value || cfg.voiceURI;
      if (window.WonderNative && window.WonderNative.getTtsVoices) {
        var list = JSON.parse(window.WonderNative.getTtsVoices() || "[]");
        var female = list.filter(function (v) { return v.female; });
        var ordered = female.concat(list.filter(function (v) { return !v.female; }));
        sel.replaceChildren();
        if (!ordered.length) { sel.add(new Option("No English voice installed", "")); return; }
        ordered.forEach(function (v) { var o = new Option(v.name + " (" + v.locale + ")" + (v.female ? " · Female" : ""), v.name); if (v.name === keep) o.selected = true; sel.add(o); });
        if (!keep && female.length) { sel.value = female[0].name; cfg.voiceURI = female[0].name; save(); }
        return;
      }
      if (!window.speechSynthesis) return;
      var voices = speechSynthesis.getVoices(); sel.innerHTML = '<option value="">System default</option>';
      voices.forEach(function (v) { var o = new Option(v.name + " (" + v.lang + ")", v.voiceURI); if (v.voiceURI === keep) o.selected = true; sel.add(o); });
    } catch (e) { console.warn("Voice list unavailable", e); }
  }
  if (window.speechSynthesis) { try { speechSynthesis.onvoiceschanged = fillVoices; } catch (e) {} }
  setTimeout(fillVoices, 900);
  setTimeout(fillVoices, 2600);
  setTimeout(showVoiceSetupIfNeeded, 3200);
  function setPuck(lng, lat, heading) {
    if (!map) return;
    if (!marker) {
      var n = document.createElement("div");
      n.className = "wn-location-marker";
      n.style.cssText = "width:42px;height:42px;display:grid;place-items:center;filter:drop-shadow(0 3px 7px #000b);font-size:30px;line-height:1";
      marker = new maplibregl.Marker({ element: n, rotationAlignment: "map", pitchAlignment: "map" });
    }
    var glyphs = {
      arrow: '<svg viewBox="0 0 64 64"><path d="M32 3 52 54 32 43 12 54 32 3Z" fill="#111820" stroke="#fff0b0" stroke-width="2.5"/><path d="M32 8 45 45 32 37 19 45 32 8Z" fill="#f0bd43" stroke="#fff4c5" stroke-width="1.2"/></svg>',
      sport: '<svg viewBox="0 0 64 64"><path d="M32 4 43 22 56 48 32 41 8 48 21 22 32 4Z" fill="#f0bd43" stroke="#fff4c5" stroke-width="2.5"/><circle cx="32" cy="30" r="4" fill="#fff"/></svg>',
      car: '<svg viewBox="0 0 64 76"><defs><linearGradient id="carBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a5"/><stop offset=".42" stop-color="#f6c34f"/><stop offset="1" stop-color="#a65d0b"/></linearGradient><linearGradient id="carGlass" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#bcecff"/><stop offset="1" stop-color="#183b59"/></linearGradient></defs><ellipse cx="32" cy="39" rx="23" ry="33" fill="#000" opacity=".42"/><path d="M13 53 9 42 13 19Q15 8 25 6h14q10 2 12 13l4 23-4 11v13H42v-7H22v7H13Z" fill="#7b430b" stroke="#ffe9a3" stroke-width="1.8"/><path d="M15 50 12 41 16 20Q18 11 26 9h12q8 2 10 11l4 21-3 9Z" fill="url(#carBody)" stroke="#fff0b6" stroke-width="1.5"/><path d="m19 23 5-8q2-3 8-3h1q6 0 8 3l5 8-3 12H22Z" fill="url(#carGlass)" stroke="#fff" stroke-width="1.5"/><path d="m22 40 20 0 4 8H18Z" fill="#d8891d" stroke="#ffe7a1" stroke-width="1.2"/><path d="M23 17 26 13h12l3 4M20 37h24M19 52l5 3h14l5-3" fill="none" stroke="#fff3c8" stroke-width="1.3"/><path d="M12 26 9 32l2 8h4l2-11M52 26l3 6-2 8h-4l-2-11" fill="#172434" stroke="#8b9eae" stroke-width="1.5"/><path d="M17 13 23 8M47 13 41 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M20 60h6v4h-6Zm18 0h6v4h-6Z" fill="#fff4d0"/></svg>',
      compass: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="25" fill="#111820" stroke="#f4c451" stroke-width="3"/><path d="m32 8 9 25-9-5-9 5 9-25Z" fill="#fff0b0"/><path d="m32 56-9-25 9 5 9-5-9 25Z" fill="#d08b25"/></svg>',
      pin: '<svg viewBox="0 0 64 64"><path d="M32 58S11 36 11 24a21 21 0 1 1 42 0C53 36 32 58 32 58Z" fill="#f0bd43" stroke="#fff4c5" stroke-width="2.5"/><circle cx="32" cy="24" r="7" fill="#17202b"/></svg>'
    };
    marker.getElement().innerHTML = glyphs[cfg.markerStyle] || glyphs.arrow;
    marker.getElement().style.cssText = cfg.markerStyle === "car" ? "width:54px;height:66px;display:grid;place-items:center;filter:drop-shadow(0 9px 12px #000d) drop-shadow(0 0 8px #f0bd4355)" : "width:50px;height:56px;display:grid;place-items:center;filter:drop-shadow(0 5px 9px #000c)";
    marker.getElement().querySelector("svg").style.cssText = "width:100%;height:100%;overflow:visible";
    marker.setLngLat([lng, lat]).setRotation(heading || 0).addTo(map);
  }
  async function reverse(lng, lat) {
    try {
      var r = await fetch(NOM + "/reverse?format=jsonv2&lat=" + lat + "&lon=" + lng + "&zoom=17&addressdetails=1", { headers: { Accept: "application/json" } });
      if (!r.ok) return null;
      var j = await r.json();
      if (j.address) {
        var cc = (j.address.country_code || "").toLowerCase();
        if (cc) userCountry = cc;
      }
      return j.name || j.display_name || null;
    } catch (e) { return null; }
  }
  async function weather(lat, lng) {
    try {
      var r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lng + "&current=temperature_2m,weather_code&timezone=auto");
      if (!r.ok) return;
      var j = await r.json();
      var t = j.current && j.current.temperature_2m, c = j.current && j.current.weather_code;
      var L = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 61: "Rain", 80: "Showers", 95: "Thunder" };
      var w = el("weather"); if (w) w.textContent = t != null ? Math.round(t) + "° · " + (L[c] || "Weather") : "";
    } catch (e) {}
  }
  function metersBetween(lon1, lat1, lon2, lat2) {
    var rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  let onFix = function (lng, lat, acc, heading, speed) {
    var accuracy = Number.isFinite(acc) ? acc : 999;
    latestFixAccuracy = accuracy;
    latestFixAt = Date.now();
    var measuredSpeed = Number.isFinite(speed) && speed >= 0 ? speed : 0;
    if (accuracy > 60) {
      if (session && !session.pendingReveal) setGuidanceUnavailable("Guidance temporarily unavailable — GPS accuracy is poor");
      return;
    }
    var previous = fix;
    var moved = previous ? metersBetween(previous.lng, previous.lat, lng, lat) : Infinity;
    var stationaryNoise = !!previous && measuredSpeed < 1.3 &&
      moved < Math.max(12, Math.min(40, Math.max(accuracy, previous.acc || 0) * 0.8));
    if (stationaryNoise) {
      // Keep the parked position, but still record the latest fix quality and age for guidance gating.
      speed = 0;
      lng = previous.lng; lat = previous.lat;
      heading = previous.heading;
      fix = { lng: lng, lat: lat, acc: accuracy, heading: heading, speed: 0, at: Date.now() };
    } else {
      speed = accuracy <= 35 ? measuredSpeed : 0;
      // Android's GPS course/heading is unreliable at walking speed and while stationary.
      heading = speed > 2.5 && Number.isFinite(heading) && heading >= 0 ? heading : (previous ? previous.heading : null);
      fix = { lng: lng, lat: lat, acc: accuracy, heading: heading, speed: speed, at: Date.now() };
    }
    var lastTimelinePoint = locationTimeline.length ? locationTimeline[locationTimeline.length - 1] : null;
    var distanceFromLastTimelinePoint = lastTimelinePoint ? metersBetween(lastTimelinePoint.lng, lastTimelinePoint.lat, lng, lat) : Infinity;
    if (cfg.locationHistoryOn && (!lastTimelinePoint || (!stationaryNoise && distanceFromLastTimelinePoint >= 100 && Date.now() - lastTimelinePoint.at > 30000))) {
      locationTimeline.push({ lat: lat, lng: lng, at: Date.now() });
      if (locationTimeline.length > 500) locationTimeline.splice(0, locationTimeline.length - 500);
      saveTimeline();
    }
    setPuck(lng, lat, heading);
    var plannedStart = el("btnStartPlannedRoute");
    if (plannedStart) plannedStart.disabled = plannedStops.length === 0 || !fix;
    var sp = speed > 1.3 ? Math.round(speed * (cfg.units === "mi" ? 2.23694 : 3.6)) : 0;
    var se = el("speed"); if (se) se.textContent = String(sp);
    if (window.__wnStage3UpdateSpeed) window.__wnStage3UpdateSpeed(speed, accuracy);
    var su = el("speedUnit"); if (su) su.textContent = cfg.units === "mi" ? "mph" : "km/h";
    var h = heading != null ? heading : map ? map.getBearing() : 0;
    var needle = el("needle"); if (needle) needle.style.transform = "translateX(-50%) rotate(" + h + "deg)";
    var nowt = Date.now();
    if (!stationaryNoise && follow && map && (nowt - (window._lastCamAt || 0) > 1200)) {
      window._lastCamAt = nowt;
      map.easeTo({ center: [lng, lat], bearing: heading != null ? heading : map.getBearing(), pitch: use3d ? cfg.pitch : 0, zoom: Math.max(map.getZoom(), 15.8), duration: 450, essential: true });
    }
    if (session && !session.pendingReveal && (nowt - (window._lastGuideAt || 0) > 1000)) {
      window._lastGuideAt = nowt;
      updateGuide(lng, lat);
    }
  };
  function amenityLabel(item) {
    var tags = item.extratags || {};
    if (item && item.category) return String(item.category).replace(/_/g, " ");
    if (tags.brand) return tags.brand;
    if (tags.operator) return tags.operator;
    if (tags.amenity) return tags.amenity.replace(/_/g, " ");
    if (tags.shop) return tags.shop.replace(/_/g, " ");
    if (tags.tourism) return tags.tourism.replace(/_/g, " ");
    var t = (item.type || item.class || "").toLowerCase();
    return (t || "place").replace(/_/g, " ");
  }
  function getPlaceName(item) {
    var tags=item.extratags||{},nd=item.namedetails||{};
    if(nd.name&&nd.name.trim())return nd.name.trim();
    if(tags.name&&tags.name.trim())return tags.name.trim();
    if(item.name&&String(item.name).trim())return String(item.name).trim();
    if(tags.brand&&tags.brand.trim())return tags.brand.trim();
    if(tags.operator&&tags.operator.trim()&&tags.operator.length>2)return tags.operator.trim();
    var first=(item.display_name||"").split(",")[0].trim();
    var generic=/^(fuel|hospital|restaurant|cafe|parking|shop|supermarket|pharmacy|bank|school|park|hotel|motel|clinic|garage|petrol|gas station)$/i;
    if(first&&!generic.test(first))return first;
    var addr=item.address||{},nice=addr.amenity||addr.shop||addr.tourism||addr.building||addr.road||first||"Place";
    return String(nice).replace(/_/g," ");
  }
  function categoryQuery(raw) {
    var q = (raw || "").toLowerCase().trim();
    var map = {
      "fuel": "fuel station OR petrol OR garage OR filling station",
      "restaurant": "restaurant OR takeaway OR fast food",
      "cafe": "cafe OR coffee OR coffee shop",
      "parking": "parking OR car park OR parking lot",
      "shop": "supermarket OR shop OR mall OR store",
      "hospital": "hospital OR clinic OR medical centre OR medical center",
      "pharmacy": "pharmacy OR chemist",
      "supermarket": "supermarket OR grocery store",
      "hotel": "hotel OR motel OR guest house",
      "usave": "Usave", "u save": "Usave", "u-save": "Usave",
      "bank": "bank OR ATM",
      "atm": "ATM OR cash machine",
      "charging station": "electric vehicle charging station OR EV charger",
      "ev charging": "electric vehicle charging station OR EV charger"
    };
    return map[q] || raw;
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\u0027/g, "&#39;");
  }
  function photonPlace(feature) {
    var p = feature.properties || {}, c = feature.geometry && feature.geometry.coordinates;
    if (!c || c.length < 2) return null;
    var name = p.name || p.street || p.osm_value || "Place";
    var street = [p.housenumber, p.street].filter(Boolean).join(" ");
    var address = { country_code: (p.countrycode || "").toLowerCase(), country: p.country || "", city: p.city || p.town || p.village || p.district || "", suburb: p.district || p.suburb || "", state: p.state || "" };
    var display = [name, street && street !== name ? street : "", address.suburb, address.city, address.state, address.country].filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ");
    return { lat: String(c[1]), lon: String(c[0]), name: name, display_name: display, type: p.osm_value || p.type || "place", class: p.osm_key || "place", address: address, extratags: {}, namedetails: { name: name }, _photon: true };
  } 
  var suggestionController = null, suggestionTimer = null, suggestionRequestId = 0;
  var suggestionCache = new Map();
  function hideSuggestions() {
    var panel = el("searchSuggestions"), input = el("q");
    if (panel) { panel.hidden = true; panel.replaceChildren(); }
    if (input) input.setAttribute("aria-expanded", "false");
  }
  function renderSuggestions(items, query) {
    var panel = el("searchSuggestions"), input = el("q");
    if (!panel || !input) return;
    panel.replaceChildren();
    var seen = new Set();
    (items || []).slice(0, 6).forEach(function (item, index) {
      var key = item.query ? "q:" + item.query.toLowerCase() : "p:" + item.lat + ":" + item.lon;
      if (seen.has(key)) return;
      seen.add(key);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "search-suggestion";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");
      var title = document.createElement("strong");
      title.textContent = item.query || getPlaceName(item);
      var detail = document.createElement("small");
      detail.textContent = item.query ? "Recent search" : (item.display_name || amenityLabel(item));
      button.appendChild(title);
      button.appendChild(detail);
      button.addEventListener("pointerdown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () {
        if (item.query) {
          input.value = item.query;
          hideSuggestions();
          search(item.query);
        } else {
          input.value = getPlaceName(item);
          hideSuggestions();
          recents.unshift({ q: input.value, at: Date.now() });
          recents.splice(50);
          saveRecents();
          openDetail(item);
          sfx("tap");
        }
      });
      panel.appendChild(button);
    });
    if (!panel.childElementCount) { hideSuggestions(); return; }
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
    var hits = el("hits");
    if (hits) hits.classList.remove("show");
  }
  function scheduleSuggestions(value) {
    if (suggestionTimer) clearTimeout(suggestionTimer);
    if (suggestionController) suggestionController.abort();
    var requestId = ++suggestionRequestId;
    var query = String(value || "").trim();
    var recentMatches = recents.filter(function (item) {
      return item && item.q && (!query || item.q.toLowerCase().includes(query.toLowerCase()));
    }).slice(0, 3).map(function (item) { return { query: item.q }; });
    if (query.length < 2) {
      renderSuggestions(recentMatches, query);
      return;
    }
    var cached = suggestionCache.get(query.toLowerCase());
    if (cached && cached.expiresAt > Date.now()) {
      renderSuggestions(cached.items.concat(recentMatches), query);
      return;
    }
    suggestionTimer = setTimeout(async function () {
      suggestionController = new AbortController();
      try {
        var url = "https://photon.komoot.io/api/?q=" + encodeURIComponent(query) + "&limit=8&lang=en" +
          (fix ? "&lat=" + fix.lat + "&lon=" + fix.lng : "");
        var timeout = AbortSignal.timeout(5000);
        var signal = typeof AbortSignal.any === "function"
          ? AbortSignal.any([suggestionController.signal, timeout])
          : suggestionController.signal;
        var response = await fetch(url, { headers: { Accept: "application/json" }, signal: signal });
        if (!response.ok) throw new Error("Autocomplete HTTP " + response.status);
        var data = await response.json();
        if (requestId !== suggestionRequestId) return;
        var items = (data.features || []).map(photonPlace).filter(Boolean);
        sortNearbyFirst(items, query, true);
        suggestionCache.set(query.toLowerCase(), { items: items.slice(0, 6), expiresAt: Date.now() + 5 * 60 * 1000 });
        renderSuggestions(items.concat(recentMatches), query);
      } catch (error) {
        if (requestId === suggestionRequestId) renderSuggestions(recentMatches, query);
      }
    }, 250);
  }
  function coordinatePlace(raw) {
    var m = raw.match(/^\\s*(-?\\d{1,2}(?:\\.\\d+)?)\\s*[, ]\\s*(-?\\d{1,3}(?:\\.\\d+)?)\\s*$/);
    if (!m) return null;
    var lat = Number(m[1]), lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat: String(lat), lon: String(lng), name: "Pinned coordinates", display_name: lat.toFixed(6) + ", " + lng.toFixed(6), type: "coordinates", class: "coordinate", address: { country: "" }, extratags: {}, namedetails: { name: "Pinned coordinates" } };
  }
  function placeRelevance(item, raw) {
    var tokens = raw.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    var name = getPlaceName(item).toLowerCase(), address = String(item.display_name || "").toLowerCase();
    var overlap = tokens.filter(function (t) { return name.indexOf(t) >= 0 || address.indexOf(t) >= 0; }).length;
    return tokens.length ? overlap / tokens.length : 0;
  }
  function placeDistance(item) { return fix ? metersBetween(fix.lng, fix.lat, +item.lon, +item.lat) : Infinity; }
  function sortNearbyFirst(list, raw, exactMatchFirst) {
    return list.sort(function (a, b) {
      var da = placeDistance(a), db = placeDistance(b);
      var ra = placeRelevance(a, raw), rb = placeRelevance(b, raw);
      // Wider searches prioritise a strong name match before proximity.
      // Nearby mode remains distance-first so a close branch is not buried.
      if (exactMatchFirst && Math.abs(ra - rb) >= 0.35) return rb - ra;
      if (Math.abs(da - db) > 80) return da - db;
      return rb - ra || da - db;
    });
  }
  function overpassPlace(element) {
    var tags = element.tags || {}, center = element.center || element;
    if (center.lat == null || center.lon == null) return null;
    var name = tags.name || tags.brand || tags.operator || tags.amenity || tags.shop || tags.tourism || "Place";
    var address = { road: tags["addr:street"] || "", suburb: tags["addr:suburb"] || "", city: tags["addr:city"] || "", state: tags["addr:state"] || "", country: tags["addr:country"] || "South Africa" };
    var display = [name, address.road, address.suburb, address.city, address.state, address.country].filter(Boolean).join(", ");
    var mainKey = Object.keys(tags).find(function (k) { return ["amenity","shop","tourism","leisure","office","healthcare","highway","place"].indexOf(k) >= 0; }) || "place";
    return { lat: String(center.lat), lon: String(center.lon), name: name, display_name: display, type: tags[mainKey] || mainKey, class: mainKey, address: address, extratags: tags, namedetails: { name: tags.name || name }, osm_type: element.type, osm_id: element.id, _overpass: true };
  }
  async function searchLocalOpenStreetMap(raw, requestId) {
    if (!fix) return [];
    // Query a wider catchment, then apply the strict 3 km nearby-results filter.
    var radius = Math.max(10000, Math.min(30000, cfg.searchRadiusKm * 1000 + 1000)), lat = fix.lat, lon = fix.lng, filters = [];
    var categories = {
      fuel: ['["amenity"="fuel"]'], restaurant: ['["amenity"~"restaurant|fast_food",i]'], cafe: ['["amenity"="cafe"]'],
      parking: ['["amenity"="parking"]'], shop: ['["shop"]'], hospital: ['["amenity"~"hospital|clinic",i]', '["healthcare"]'],
      pharmacy: ['["amenity"="pharmacy"]'], charge: ['["amenity"="charging_station"]'], "ev charging": ['["amenity"="charging_station"]'], "charging station": ['["amenity"="charging_station"]'], atm: ['["amenity"="atm"]'], school: ['["amenity"="school"]'], hotel: ['["tourism"="hotel"]'],
      bank: ['["amenity"="bank"]'], supermarket: ['["shop"="supermarket"]'], food: ['["amenity"~"restaurant|fast_food|cafe",i]'],
      "fast food": ['["amenity"="fast_food"]'], "gas station": ['["amenity"="fuel"]']
    };
    var key = raw.toLowerCase().trim(), normalizedKey = key.replace(/[^a-z0-9]/g, "");
    if (normalizedKey === "usave" || normalizedKey === "shopriteusave") {
      var pattern = "u[ .-]?save|shoprite[ .-]?u[ .-]?save";
      ["name","brand","operator","alt_name","short_name","official_name"].forEach(function(field){
        filters.push('nwr(around:'+radius+','+lat+','+lon+')["'+field+'"~"'+pattern+'",i];');
      });
      filters.push('nwr(around:'+radius+','+lat+','+lon+')["shop"="supermarket"]["name"~"u[ .-]?save",i];');
    } else if (categories[key]) {
      filters = categories[key].map(function (f) { return "nwr(around:" + radius + "," + lat + "," + lon + ")" + f + ";"; });
    } else {
      var safe = raw.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().split(/\s+/).join(".*").slice(0, 70);
      if (!safe) return [];
      filters = [
        'nwr(around:' + radius + ',' + lat + ',' + lon + ')["name"~"' + safe + '",i];',
        'nwr(around:' + radius + ',' + lat + ',' + lon + ')["brand"~"' + safe + '",i];',
        'nwr(around:' + radius + ',' + lat + ',' + lon + ')["operator"~"' + safe + '",i];'
      ];
    }
    var query = "[out:json][timeout:10];(" + filters.join("") + ");out center tags 80;";
    var endpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
    for (var i = 0; i < endpoints.length; i++) {
      try {
        var response = await fetch(endpoints[i], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json" }, body: "data=" + encodeURIComponent(query), signal: searchSignal(11000) });
        if (requestId !== searchRequestId) return [];
        if (!response.ok) continue;
        var payload = await response.json();
        return (payload.elements || []).map(overpassPlace).filter(Boolean);
      } catch (error) {
        if (requestId !== searchRequestId) return [];
        console.warn("Nearby OpenStreetMap query failed:", error);
      }
    }
    return [];
  }
  function mergePlaceResults(target, incoming) {
    incoming.forEach(function (item) {
      if (!item || !Number.isFinite(+item.lat) || !Number.isFinite(+item.lon)) return;
      var name = getPlaceName(item).trim().toLowerCase();
      var duplicate = target.some(function (other) {
        var sameName = getPlaceName(other).trim().toLowerCase() === name;
        return (item.osm_id && other.osm_id && item.osm_id === other.osm_id) || (sameName && metersBetween(+other.lon, +other.lat, +item.lon, +item.lat) < 45);
      });
      if (!duplicate) target.push(item);
    });
    return target;
  }
  async function search(q, wideSearch) {
    if (!q || !q.trim()) return;
    hideSuggestions();
    if (searchAbortController) searchAbortController.abort();
    searchAbortController = new AbortController();
    var requestId = ++searchRequestId, raw = q.trim(), wide = !!wideSearch;
    var coord = coordinatePlace(raw);
    if (coord) { openDetail(coord); if (map) map.flyTo({ center: [+coord.lon, +coord.lat], zoom: 16, duration: 850 }); sfx("tap"); return; }
    var homeQuery = /^(home|my home)$/i.test(raw), workQuery = /^(work|my work)$/i.test(raw);
    if ((homeQuery || workQuery) && (homeQuery ? savedHome : savedWork)) {
      var saved = homeQuery ? savedHome : savedWork;
      routeTo({ lng: +saved.lng, lat: +saved.lat, name: saved.name || (homeQuery ? "Home" : "Work") });
      return;
    }
    window.__NOVANAV_SEARCH_STATUS = "searching";
    status(wide ? "Searching all areas…" : "Finding real places near you…");
    el("hits").classList.add("show"); el("hits").innerHTML = '<div class="row search-progress"><small>Finding places near you…</small></div>';
    el("routes").classList.remove("show"); el("detail").classList.remove("show"); sfx("search");
    try {
      var queryText = categoryQuery(raw), cc = userCountry || "za", list = [];
      var localPromise = searchLocalOpenStreetMap(raw, requestId).catch(function () { return []; });
      var photonUrl = "https://photon.komoot.io/api/?q=" + encodeURIComponent(queryText) + "&limit=25&lang=en" + (fix ? "&lat=" + fix.lat + "&lon=" + fix.lng : "");
      var photonPromise = fetch(photonUrl, { headers: { Accept: "application/json" }, signal: searchSignal(6500) }).then(function (r) {
        if (!r.ok) throw new Error("Photon HTTP " + r.status);
        return r.json();
      }).then(function (data) {
        return (data.features || []).map(photonPlace).filter(Boolean).filter(function (x) { return wide || !cc || !x.address.country_code || x.address.country_code === cc; });
      }).catch(function (error) { console.warn("Photon search:", error); return []; });
      var normalizedSearch = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
      var usavePhotonPromise = normalizedSearch === "usave" || normalizedSearch === "shopriteusave"
        ? Promise.all(["U Save","U-Save"].map(function(alias){
            return fetch("https://photon.komoot.io/api/?q="+encodeURIComponent(alias)+"&limit=15&lang=en"+(fix?"&lat="+fix.lat+"&lon="+fix.lng:""),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(6500)})
              .then(function(r){return r.ok?r.json():{features:[]};}).then(function(data){return(data.features||[]).map(photonPlace).filter(Boolean);}).catch(function(){return[];});
          })).then(function(groups){return groups.reduce(function(all,group){return all.concat(group);},[]);})
        : Promise.resolve([]);
      var d = fix && !wide ? 0.027 : null;
      var viewbox = d != null ? "&viewbox=" + (fix.lng-d) + "," + (fix.lat+d) + "," + (fix.lng+d) + "," + (fix.lat-d) + "&bounded=1" : "";
      var countryFilter = wide ? "" : "&countrycodes=" + encodeURIComponent(cc);
      var nomUrl = NOM + "/search?format=jsonv2&q=" + encodeURIComponent(queryText) + "&limit=25&addressdetails=1&extratags=1&namedetails=1" + countryFilter + viewbox;
      var nomPromise = fetch(nomUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6500) }).then(function (r) {
        if (!r.ok) throw new Error("Nominatim HTTP " + r.status);
        return r.json();
      }).catch(function (error) { console.warn("Nominatim search:", error); return []; });

      function renderResults() {
        if (requestId !== searchRequestId) return;
        if (fix && !wide) list = list.filter(function (item) { return placeDistance(item) <= cfg.searchRadiusKm * 1000; });
        sortNearbyFirst(list, raw, wide);
        if (!list.length) return;
        el("hits").innerHTML = list.slice(0, 30).map(function (item, i) {
          var name = getPlaceName(item), country = (item.address && item.address.country) || "";
          var tag = amenityLabel(item), distanceLabel = fix ? " · " + fmtDist(placeDistance(item)) : "";
          var sourceLabel = item._overpass ? " · Nearby OSM" : "";
          return '<button type="button" class="row" data-i="' + i + '"><div class="title">' + escapeHtml(name) + '</div><small>' + escapeHtml(item.display_name || "") + '</small><span class="tag">' + escapeHtml(tag) + (country ? " · " + escapeHtml(country) : "") + escapeHtml(distanceLabel + sourceLabel) + "</span></button>";
        }).join("");
        el("hits").querySelectorAll(".row[data-i]").forEach(function (btn) { btn.onclick = function () { openDetail(list[+btn.dataset.i]); sfx("tap"); }; });
      }

      // Render the fast global geocoders first. A slower Overpass response must not
      // hold the entire search screen hostage.
      var fastResults = await Promise.all([photonPromise, nomPromise, usavePhotonPromise]);
      window.__NOVANAV_SEARCH_STATUS = "search complete";
      window.__NOVANAV_LAST_SEARCH_ERROR = "";
      if (requestId !== searchRequestId) return;
      mergePlaceResults(list, fastResults[0]); mergePlaceResults(list, fastResults[1]); mergePlaceResults(list, fastResults[2]);
      if (list.length) {
        recents.unshift({ q: raw, at: Date.now() }); saveRecents();
        renderResults();
        status(list.length + (wide ? " results · checking local map data…" : " nearby results · checking local map data…"));
      } else {
        el("hits").innerHTML = '<div class="row search-progress"><small>Checking nearby OpenStreetMap places…</small></div>';
        status("Checking nearby places…");
      }

      // Add local OSM results when they arrive, without blocking the initial cards.
      localPromise.then(function (localResults) {
        if (requestId !== searchRequestId) return;
        var before = list.length;
        mergePlaceResults(list, localResults);
        if (fix &&!wide) list = list.filter(function (item) { return placeDistance(item) <= 3000; });
        if (list.length) {
          if (!before) { recents.unshift({ q: raw, at: Date.now() }); saveRecents(); }
          renderResults();
          status(list.length + (wide ? " results · wider search" : " nearby results · within " + cfg.searchRadiusKm + " km"));
          sfx("ok");
        } else {
          el("hits").innerHTML = '<div class="row"><div class="title">No matching place found</div><small>' + (wide ? "Try a shorter name or a nearby landmark." : "No match within " + cfg.searchRadiusKm + " km. Try a street name or search all areas.") + '</small>' +
            (!wide && fix ? '<button type="button" class="btn btn-accent" id="btnSearchWider" style="margin-top:10px">Search all areas</button>' : "") +
            (/^u[ -]?save$/i.test(raw.trim()) ? '<p class="usave-fallback">Not listed in the free map index? <a href="https://www.usave.co.za/store-locator.html" target="_blank" rel="noopener">Open the official U-Save store locator</a>.</p>' : "") + "</div>";
          bind("btnSearchWider", "onclick", function () { search(raw, true); });
          status("No matching places found"); sfx("error");
        }
      });
    } catch (error) {
      if (requestId !== searchRequestId) return;
      console.error("[NovaNav] Search failed:", error);
      window.__NOVANAV_SEARCH_STATUS = "unavailable";
      window.__NOVANAV_LAST_SEARCH_ERROR = String(error && error.message || error).slice(0, 180);
      status("Search unavailable — check your connection");
      el("hits").innerHTML = '<div class="row"><small>Search service unavailable. Try again in a moment.</small></div>';
      sfx("error");
    }
  }
  async function loadPlaceImage(item, token) {
    var frame = el("detailPhoto"), img = el("detailPhotoImg"), credit = el("detailPhotoCredit");
    if (!frame || !img) return;
    frame.hidden = true;
    img.removeAttribute("src");
    if (credit) credit.textContent = "";
    if (!item || item.type === "coordinates" || item.source === "Device location" || !navigator.onLine) return;

    var name = getPlaceName(item);
    var address = item.address || {};
    var area = address.suburb || address.city || address.town || address.village || "";
    var brand = (item.extratags && (item.extratags.brand || item.extratags.operator)) || name;
    var stopWords = ["the", "and", "shop", "store", "restaurant", "cafe", "coffee", "supermarket", "mall", "fuel", "station", "south", "africa", "limited"];
    var tokens = [...new Set((String(brand) + " " + String(name)).toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").split(/\s+/)
      .filter(function (word) { return word.length >= 3 && !stopWords.includes(word); }))];
    var areaTokens = [...new Set(String(area).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/)
      .filter(function (word) { return word.length >= 3 && !stopWords.includes(word); }))];
    var directCommons = item.extratags && item.extratags.wikimedia_commons ? String(item.extratags.wikimedia_commons) : "";
    var directTokens = directCommons.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter(function (word) { return word.length >= 3; });
    if (!tokens.length && !directTokens.length) return;
    function matchesTitle(value) {
      var normalized = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
      if (directTokens.length && directTokens.some(function (word) { return normalized.includes(word); })) return true;
      var nameMatch = tokens.some(function (word) { return normalized.includes(word); });
      var areaMatch = !areaTokens.length || areaTokens.some(function (word) { return normalized.includes(word); });
      return nameMatch && areaMatch;
    }
    function plainText(value) {
      var node = document.createElement("div");
      node.innerHTML = String(value || "");
      return (node.textContent || "").replace(/\s+/g, " ").trim();
    }
    function showImage(url, sourceTitle, sourceUrl, licenseText, creator, licenseUrl) {
      return new Promise(function (resolve) {
        if (!url || token !== detailImageToken || !licenseText) { resolve(false); return; }
        img.onload = function () {
          if (token !== detailImageToken) { resolve(false); return; }
          frame.hidden = false;
          if (credit) {
            credit.replaceChildren(document.createTextNode("Photo: "));
            var sourceLink = document.createElement("a");
            sourceLink.href = sourceUrl;
            sourceLink.target = "_blank";
            sourceLink.rel = "noopener noreferrer";
            sourceLink.textContent = sourceTitle || "Image source";
            credit.appendChild(sourceLink);
            credit.appendChild(document.createTextNode(" · " + licenseText + (creator ? " · " + creator : "")));
            if (licenseUrl) {
              credit.appendChild(document.createTextNode(" · "));
              var licenseLink = document.createElement("a");
              licenseLink.href = licenseUrl;
              licenseLink.target = "_blank";
              licenseLink.rel = "noopener noreferrer";
              licenseLink.textContent = "license";
              credit.appendChild(licenseLink);
            }
          }
          resolve(true);
        };
        img.onerror = function () { img.removeAttribute("src"); resolve(false); };
        img.src = url;
      });
    }

    try {
      // Wikimedia Commons results are accepted only with a matching title and
      // explicit reusable license metadata.
      var queries = [directCommons.replace(/^File:/i, ""), brand + " " + area, name + " " + area].filter(Boolean);
      for (var q = 0; q < queries.length; q++) {
        var endpoint = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent(queries[q]) +
          "&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1000&format=json&origin=*";
        var response = await fetch(endpoint, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
        if (!response.ok) continue;
        var data = await response.json();
        var pages = data && data.query && data.query.pages ? Object.values(data.query.pages) : [];
        for (var p = 0; p < pages.length; p++) {
          var page = pages[p], info = page.imageinfo && page.imageinfo[0];
          if (!info || !matchesTitle(page.title)) continue;
          var metadata = info.extmetadata || {};
          var licenseText = plainText(metadata.LicenseShortName && metadata.LicenseShortName.value);
          if (!/(CC0|CC BY(?:-SA)?|Public domain|PDM)/i.test(licenseText)) continue;
          var creator = plainText(metadata.Artist && metadata.Artist.value || metadata.Credit && metadata.Credit.value);
          var title = (page.title || "Wikimedia Commons image").replace(/^File:/, "");
          var source = "https://commons.wikimedia.org/wiki/" + encodeURIComponent((page.title || "").replace(/ /g, "_"));
          var licenseUrl = plainText(metadata.LicenseUrl && metadata.LicenseUrl.value);
          if (await showImage(info.thumburl || info.url, title, source, licenseText, creator, licenseUrl)) return;
        }
      }

      // Openverse results are restricted to reusable licenses and must match
      // at least one distinctive word from the actual place/brand name.
      var openverseUrl = "https://api.openverse.org/v1/images/?q=" + encodeURIComponent(name + " " + area) +
        "&page_size=10&license=by,by-sa,cc0,pdm";
      var openverse = await fetch(openverseUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
      if (openverse.ok) {
        var openverseData = await openverse.json();
        var results = openverseData.results || [];
        for (var i = 0; i < results.length; i++) {
          var photo = results[i];
          if (!photo.thumbnail || !matchesTitle((photo.title || "") + " " + (photo.description || ""))) continue;
          var license = String(photo.license || "").toUpperCase();
          if (!["BY", "BY-SA", "CC0", "PDM"].includes(license)) continue;
          var licenseName = license + (photo.license_version ? " " + photo.license_version : "");
          if (await showImage(
            photo.thumbnail,
            photo.title || "Openverse image",
            photo.foreign_landing_url || photo.url || "https://openverse.org/",
            licenseName,
            photo.creator || "",
            photo.license_url || ""
          )) return;
        }
      }
    } catch (error) {
      if (token === detailImageToken) console.warn("[NovaNav] Licensed place photo lookup failed:", error);
    }
  }
  function placeAddress(item) {
    if (item && typeof item.display_name === "string" && item.display_name) return item.display_name;
    if (item && typeof item.address === "string" && item.address) return item.address;
    var address = item && item.address && typeof item.address === "object" ?item.address : {};
    return [address.house_number, address.road, address.suburb, address.city || address.town || address.village, address.state, address.postcode]
      .filter(Boolean).join(", ") || (item && Number.isFinite(+item.lat) ? Number(item.lat).toFixed(5) + ", " + Number(item.lng != null ? item.lng : item.lon).toFixed(5) : "Address unavailable");
  }
  function placeSnapshot(item) {
    var lng = Number(item && (item.lon != null ? item.lon : item.lng));
    var lat = Number(item && item.lat);
    var tags = item && item.extratags && typeof item.extratags === "object" ? item.extratags : {};
    return {
      name: getPlaceName(item),
      lat: lat,
      lon: lng,
      lng: lng,
      display_name: placeAddress(item),
      category: amenityLabel(item),
      type: item && item.type || "saved",
      address: item && item.address && typeof item.address === "object" ? item.address : {},
      extratags: {
        opening_hours: tags.opening_hours || "",
        phone: tags.phone || tags["contact:phone"] || "",
        website: tags.website || tags["contact:website"] || "",
        cuisine: tags.cuisine || "",
        brand: tags.brand || "",
        wheelchair: tags.wheelchair || ""
      },
      source: item && item.source || "OpenStreetMap",
      cachedAt: Date.now()
    };
  }
  function openDetail(item) {
    if (!item) return;
    currentDetail = item;
    var token = ++detailImageToken;
    var name = getPlaceName(item);
    el("detailType").textContent = amenityLabel(item);
    el("detailName").textContent = name;
    el("detailAddr").textContent = placeAddress(item);
    var tags = item.extratags || {};
    var phone = tags.phone || tags["contact:phone"] || "";
    var websiteRaw = tags.website || tags["contact:website"] || "";
    var callButton = el("btnCallPlace");
    if (callButton) { callButton.hidden = !phone; callButton.dataset.phone = String(phone).replace(/[^0-9+]/g, ""); }
    var websiteButton = el("btnWebsitePlace");
    var websiteUrl = "";
    if (websiteRaw) {
      try {
        var candidate = /^https?:\/\//i.test(websiteRaw) ? websiteRaw : "https://" + websiteRaw;
        var parsed = new URL(candidate);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") websiteUrl = parsed.href;
      } catch (error) { console.warn("[NovaNav] Ignoring invalid place website", error); }
    }
    if (websiteButton) { websiteButton.hidden = !websiteUrl; websiteButton.dataset.url = websiteUrl; }
    var facts = [
      tags.opening_hours ? ["Hours", tags.opening_hours] : null,
      tags.phone || tags["contact:phone"] ? ["Phone", tags.phone || tags["contact:phone"]] : null,
      tags.website || tags["contact:website"] ? ["Website", tags.website || tags["contact:website"]] : null,
      tags.cuisine ? ["Cuisine", String(tags.cuisine).replace(/;/g, ", ")] : null,
      tags.brand ? ["Brand", tags.brand] : null,
      tags.wheelchair ? ["Accessibility", tags.wheelchair] : null
    ].filter(Boolean);
    var reviewQuery = name + " " + (item.display_name || "");
    var reviewUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(reviewQuery);
    var reviewSection = item.source === "Device location"
      ? '<div class="place-reviews"><b>Reviews unavailable</b><span>This saved item contains coordinates only; no business listing or review source was verified.</span></div>'
      : '<div class="place-reviews"><b>Ratings & reviews</b><span>Open the matching Google Maps listing to see its current public rating and visitor reviews. NovaNav does not copy or display Google review data.</span><a class="review-link" href="' + reviewUrl + '" target="_blank" rel="noopener noreferrer">Open review source ↗</a></div>';
    var sourceLabel = item.cachedAt || item.savedAt ? "Saved on this device · " + (item.source || "Place data") : (item.source || "Place details · OpenStreetMap");
    el("detailMeta").innerHTML = '<div class="place-facts"><span class="place-source">' + escapeHtml(sourceLabel) + '</span>' +
      facts.map(function (fact) { return '<div class="place-fact"><b>' + escapeHtml(fact[0]) + '</b><span>' + escapeHtml(fact[1]) + '</span></div>'; }).join("") +
      reviewSection + '</div>';
    loadPlaceImage(item, token);
    el("detail").classList.add("show"); el("hits").classList.remove("show");
    var lng = Number(item.lon != null ? item.lon : item.lng), lat = Number(item.lat);
    if (map && Number.isFinite(lng) && Number.isFinite(lat)) {
      map.flyTo({ center: [lng, lat], zoom: 16, pitch: use3d ? cfg.pitch : 0, duration: 1200 });
      if (window._tmpMarker) window._tmpMarker.remove();
      window._tmpMarker = new maplibregl.Marker({ color: cfg.accentColor }).setLngLat([lng, lat]).addTo(map);
    }
  }
  function diagnosticSafeError(value) {
    return String(value || "none")
      .replace(/https?:\/\/[^\s]+/gi, "[external request]")
      .replace(/(?:token|api[_-]?key|authorization)[=: ]+[^\s&]+/gi, "[redacted]")
      .replace(/-?\d{1,3}\.\d{3,}/g, "[number]")
      .slice(0, 150);
  }
  function buildDiagnosticReport() {
    var appVersion = window.WonderNative && window.WonderNative.appVersion ? window.WonderNative.appVersion() : "Web preview";
    var provider = window.__NOVANAV_MAP_PROVIDER_INFO || {};
    var mapState = map && map.isStyleLoaded && map.isStyleLoaded() ? "ready" : "loading/unavailable";
    return [
      "NovaNav diagnostic report",
      "App version: " + appVersion,
      "Package ID: com.wonder.navigation",
      "Runtime: " + (window.WonderNative ? "Android WebView" : "Web preview"),
      "Network: " + (navigator.onLine ? "online" : "offline"),
      "Map provider: " + (provider.vector || "unavailable"),
      "Map style: " + cfg.mapStyle,
      "Map state: " + mapState,
      "Search providers: Photon, Nominatim, Overpass",
      "Search status: " + (window.__NOVANAV_SEARCH_STATUS || "not started"),
      "Routing provider: public OSRM driving service",
      "Routing status: " + (window.__NOVANAV_ROUTE_STATUS || "not started"),
      "Last map error: " + diagnosticSafeError(window.__NOVANAV_LAST_MAP_ERROR),
      "Last search error: " + diagnosticSafeError(window.__NOVANAV_LAST_SEARCH_ERROR),
      "Last route error: " + diagnosticSafeError(window.__NOVANAV_LAST_ROUTE_ERROR),
      "Generated: " + new Date().toISOString(),
      "Privacy: no GPS coordinates, saved places, credentials or access tokens included."
    ].join("\n");
  }
  bind("btnReviewDiagnostics", "onclick", function () {
    el("diagnosticText").textContent = buildDiagnosticReport();
    el("diagnosticSheet").hidden = false;
  });
  bind("btnCloseDiagnostics", "onclick", function () { el("diagnosticSheet").hidden = true; });
  bind("btnCopyDiagnostics", "onclick", async function () {
    var report = el("diagnosticText").textContent || "";
    try { await navigator.clipboard.writeText(report); status("Diagnostic report copied"); }
    catch (error) { status("Clipboard unavailable — select and copy the report"); }
  });
  bind("btnEmergency", "onclick", function () {
    var isSouthAfrica = String(userCountry || "za").toLowerCase() === "za";
    ["btnEmergency112", "btnEmergency10111", "btnEmergency10177"].forEach(function (id) { el(id).hidden = !isSouthAfrica; });
    el("emergencyRegionNote").hidden = isSouthAfrica;
    el("emergencySheet").hidden = false;
  });
  bind("btnCloseEmergency", "onclick", function () { el("emergencySheet").hidden = true; });
  bind("btnEmergency112", "onclick", function () { window.location.href = "tel:112"; });
  bind("btnEmergency10111", "onclick", function () { window.location.href = "tel:10111"; });
  bind("btnEmergency10177", "onclick", function () { window.location.href = "tel:10177"; });
  bind("btnCloseCoordinates", "onclick", function () {
    el("coordinateSheet").hidden = true;
    if (window._coordinateMarker) { window._coordinateMarker.remove(); window._coordinateMarker = null; }
  });
  bind("btnCopyCoordinates", "onclick", async function () {
    var point = window.__novanavPinnedCoordinates;
    if (!point) return;
    var value = point.lat.toFixed(6) + ", " + point.lng.toFixed(6);
    try { await navigator.clipboard.writeText(value); status("Coordinates copied"); }
    catch (error) { status("Clipboard is unavailable on this device"); }
  });
  bind("btnRouteToCoordinates", "onclick", function () {
    var point = window.__novanavPinnedCoordinates;
    if (!point) return;
    el("coordinateSheet").hidden = true;
    routeTo({ lat: point.lat, lng: point.lng, name: "Pinned coordinates" });
  });
  bind("btnCloseDetail", "onclick", function () {
    el("detail").classList.remove("show");
    if (window._tmpMarker) { window._tmpMarker.remove(); window._tmpMarker = null; }
  });
  bind("btnGoHere", "onclick", function () {
    if (!currentDetail || !fix) { status("Waiting for your location…"); return; }
    routeTo({ lng: +currentDetail.lon, lat: +currentDetail.lat, name: currentDetail.display_name });
    el("detail").classList.remove("show");
  });
  bind("btnRoutePlan", "onclick", openRouteStops);
  bind("btnCloseRouteStops", "onclick", function () { el("routeStopsSheet").hidden = true; });
  bind("btnClearPlannedStops", "onclick", function () {
    plannedStops.splice(0, plannedStops.length);
    savePlannedStopOrder();
    status("Route plan cleared");
  });
  bind("btnStartPlannedRoute", "onclick", async function () {
    if (!plannedStops.length) return;
    if (!fix) { status("Waiting for GPS before starting the route"); sfx("error"); return; }
    var finalStop = plannedStops[plannedStops.length - 1];
    var destination = Object.assign({}, finalStop, { stops: plannedStops.slice(0, -1) });
    el("routeStopsSheet").hidden = true;
    await routeTo(destination);
  });
  bind("btnAddStop", "onclick", function () { if (currentDetail) addPlannedStop(currentDetail); });
  bind("btnFav", "onclick", function () {
    if (!currentDetail) return;
    var saved = placeSnapshot(currentDetail);
    saved.at = Date.now();
    favs.unshift(saved);
    favs.splice(50);
    saveFavs(); status("Saved with place details on this device"); sfx("ok");
  });
  bind("btnSetHome", "onclick", function () { if (currentDetail) setSavedPlace("home", placeSnapshot(currentDetail)); });
  bind("btnSetWork", "onclick", function () { if (currentDetail) setSavedPlace("work", placeSnapshot(currentDetail)); });
  bind("btnCallPlace", "onclick", function () {
    var phone = el("btnCallPlace").dataset.phone || "";
    if (phone) window.location.href = "tel:" + phone;
  });
  bind("btnWebsitePlace", "onclick", function () {
    var url = el("btnWebsitePlace").dataset.url || "";
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  });
  bind("btnCopyAddress", "onclick", async function () {
    var address = currentDetail ? placeAddress(currentDetail) : "";
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      status("Address copied");
    } catch (error) {
      var field = document.createElement("textarea");
      field.value = address; field.setAttribute("readonly", "");
      field.style.position = "fixed"; field.style.opacity = "0";
      document.body.appendChild(field); field.select();
      var copied = document.execCommand("copy");
      field.remove();
      status(copied ? "Address copied" : "Could not copy address on this device");
    }
    sfx("ok");
  });
  bind("btnSharePlace", "onclick", function () {
    if (!currentDetail) return;
    var address = placeAddress(currentDetail);
    var url = "https://www.openstreetmap.org/?mlat=" + Number(currentDetail.lat).toFixed(6) +
      "&mlon=" + Number(currentDetail.lon != null ? currentDetail.lon : currentDetail.lng).toFixed(6);
    var message = getPlaceName(currentDetail) + " — " + address + "\n" + url;
    if (window.WonderNative && window.WonderNative.shareText) window.WonderNative.shareText(message);
    else if (navigator.share) navigator.share({ title: getPlaceName(currentDetail), text: message }).catch(function () {});
    else status("Place sharing is unavailable on this device");
    sfx("tap");
  });
  bind("btnHomeShortcut", "onclick", function () { if (savedHome) routeTo(savedHome); else { status("Set Home in Settings or from a place card"); sfx("error"); } });
  bind("btnWorkShortcut", "onclick", function () { if (savedWork) routeTo(savedWork); else { status("Set Work in Settings or from a place card"); sfx("error"); } });
  bind("btnHistory", "onclick", openHistory);
  bind("btnCloseHistory", "onclick", closeHistory);
  bind("btnClearHistory", "onclick", function () { recents.splice(0); tripHistory.splice(0); locationTimeline.splice(0); saveRecents(); saveTrips(); saveTimeline(); renderHistory(); status("Local history and timeline cleared"); sfx("ok"); });
  if (el("historySheet")) el("historySheet").addEventListener("click", function (e) { if (e.target === el("historySheet")) closeHistory(); });
  bind("btnSetHomeHere", "onclick", function () { if (fix) setSavedPlace("home", { name: "Home", lat: fix.lat, lng: fix.lng }); else status("Waiting for GPS location…"); });
  bind("btnSetWorkHere", "onclick", function () { if (fix) setSavedPlace("work", { name: "Work", lat: fix.lat, lng: fix.lng }); else status("Waiting for GPS location…"); });
  bind("btnShareLocation", "onclick", function () {
    if (!fix) { status("Waiting for your GPS location…"); sfx("error"); return; }
    var link = "https://www.openstreetmap.org/?mlat=" + fix.lat.toFixed(6) + "&mlon=" + fix.lng.toFixed(6) + "#map=17/" + fix.lat.toFixed(6) + "/" + fix.lng.toFixed(6);
    var message = "My current location: " + link;
    if (window.WonderNative && window.WonderNative.shareText) window.WonderNative.shareText(message);
    else if (navigator.share) navigator.share({ title: "My NovaNav location", text: message }).catch(function () {});
    else status("Location sharing is unavailable on this device");
    sfx("ok");
  });
  bind("btnTestVoice", "onclick", function () { lastSpoken = ""; speak("Hello. This is your NovaNav voice guidance."); if (!window.WonderNative) status("Using your phone's available browser voice"); sfx("tap"); });
  bind("btnInstallVoice", "onclick", function () { if (window.WonderNative && window.WonderNative.openTtsSettings) window.WonderNative.openTtsSettings(); else if (window.WonderNative && window.WonderNative.installTtsVoiceData) window.WonderNative.installTtsVoiceData(); else status("Open Android Settings, then Text-to-speech output"); sfx("tap"); });
  function closeVoiceSetup() { var panel = el("voiceSetup"); if (panel) panel.classList.remove("show"); cfg.voiceSetupSeen = true; save(); }
  function showVoiceSetupIfNeeded() {
    if (!cfg.voiceOn || cfg.voiceSetupSeen) return;
    var voices = [];
    try { voices = window.WonderNative && window.WonderNative.getTtsVoices ? JSON.parse(window.WonderNative.getTtsVoices() || "[]") : (window.speechSynthesis ? speechSynthesis.getVoices() : []); } catch (e) {}
    if (voices.length && cfg.voiceURI) return;
    var panel = el("voiceSetup"); if (panel) panel.classList.add("show");
  }
  bind("btnVoiceSetup", "onclick", function () { if (window.WonderNative && window.WonderNative.openTtsSettings) window.WonderNative.openTtsSettings(); closeVoiceSetup(); });
  bind("btnVoiceSetupLater", "onclick", closeVoiceSetup);
  function makeBackup() {
    var data = { app: "NovaNav", legacyApp: "Wonder Navigation", schema: 1, createdAt: new Date().toISOString(), data: {} };
    Object.keys(localStorage).filter(function (k) { return k.indexOf("wn_") === 0; }).forEach(function (k) { data.data[k] = localStorage.getItem(k); });
    return JSON.stringify(data, null, 2);
  }
  window.importBackupFromNative = function (raw) {
    try {
      var backup = JSON.parse(raw);
      if (!backup || (backup.app !== "NovaNav" && backup.app !== "Wonder Navigation") || !backup.data || typeof backup.data !== "object") throw new Error("Invalid backup file");
      Object.keys(backup.data).forEach(function (k) { if (k.indexOf("wn_") === 0 && typeof backup.data[k] === "string") localStorage.setItem(k, backup.data[k]); });
      status("Backup restored. Reloading…");
      setTimeout(function () { location.reload(); }, 500);
    } catch (e) { status("Could not restore backup: " + (e.message || "Invalid file")); }
  };
  window.onBackupSaved = function () { status("Backup saved. Keep the JSON file in Downloads or Documents."); };
  window.onBackupError = function (message) { status("Backup error: " + message); };
  bind("btnBackupExport", "onclick", function () { if (window.WonderNative && window.WonderNative.saveBackup) window.WonderNative.saveBackup(makeBackup()); else status("Backup is available in the Android app."); });
  bind("btnBackupImport", "onclick", function () { if (window.WonderNative && window.WonderNative.restoreBackup) window.WonderNative.restoreBackup(); else status("Restore is available in the Android app."); });
  bind("btnCheckUpdates", "onclick", function () { checkForUpdates(true); sfx("tap"); });
  bind("btnCloseUpdate", "onclick", closeUpdateSheet);
  if (el("updateSheet")) el("updateSheet").addEventListener("click", function (e) { if (e.target === el("updateSheet")) closeUpdateSheet(); });
  bind("btnDownloadUpdate", "onclick", function () {
    if (!availableUpdate || !window.WonderNative || !window.WonderNative.downloadApk) { el("updateStatus").textContent = "In-app APK downloads require the installed Android app."; return; }
    el("btnDownloadUpdate").disabled = true; el("updateStatus").textContent = "Starting APK download…";
    if (!window.WonderNative.downloadApk(availableUpdate.url, availableUpdate.name)) { el("btnDownloadUpdate").disabled = false; el("updateStatus").textContent = "Could not start the download."; }
    else el("updateStatus").textContent = "Downloading " + availableUpdate.tag + " in the background. Android will notify you when it finishes.";
  });
  bind("btnInstallUpdate", "onclick", function () { if (window.WonderNative && window.WonderNative.installDownloadedUpdate) { el("updateStatus").textContent = "Opening Android installer…"; window.WonderNative.installDownloadedUpdate(); } });
  function flattenRouteSteps(route) {
    var steps = [];
    (route.legs || []).forEach(function (leg, legIndex) {
      (leg.steps || []).forEach(function (step) {
        steps.push(Object.assign({}, step, { _legIndex: legIndex, _legCount: (route.legs || []).length }));
      });
    });
    return steps;
  }
  let routeTo = async function (dest) {
    if (!fix || latestFixAccuracy > 60 || Date.now() - latestFixAt > 15000) {
      if (session) setGuidanceUnavailable("Guidance temporarily unavailable — waiting for GPS");
      status("Need a recent, usable GPS fix first"); sfx("error"); return;
    }
    if (!map) return;
    var finalDestination = {
      name: dest && dest.name || "Destination",
      lat: Number(dest && dest.lat),
      lng: Number(dest && (dest.lng != null ? dest.lng : dest.lon))
    };
    var stops = Array.isArray(dest && dest.stops) ? dest.stops.map(function (stop) {
      return { name: stop.name || "Stop", lat: Number(stop.lat), lng: Number(stop.lng != null ? stop.lng : stop.lon) };
    }).filter(function (stop) { return Number.isFinite(stop.lat) && Number.isFinite(stop.lng); }).slice(0, 8) : [];
    if (!Number.isFinite(finalDestination.lat) || !Number.isFinite(finalDestination.lng)) {
      status("That destination does not have valid coordinates");
      sfx("error");
      return;
    }
    var waypoints = [{ name: "Current location", lat: fix.lat, lng: fix.lng }].concat(stops, [finalDestination]);
    if (activeRouteController) activeRouteController.abort();
    var requestId = ++routeRequestId;
    var routeController = new AbortController();
    activeRouteController = routeController;
    cancelSpeech();
    if (session) {
      session.pendingRouteChange = true;
      setGuidanceUnavailable("Recalculating route — guidance paused");
    }
    window.__NOVANAV_ROUTE_STATUS = "routing";
    status(stops.length ? "Planning route with " + stops.length + " stops…" : "Finding best routes…");
    try {
      var coordinatePath = waypoints.map(function (point) { return point.lng + "," + point.lat; }).join(";");
      var url = OSRM + "/route/v1/driving/" + coordinatePath + "?overview=full&geometries=geojson&steps=true&alternatives=true";
      var routeTimeout = setTimeout(function () { routeController.abort(); }, 15000);
      var response;
      try { response = await fetch(url, { signal: routeController.signal }); }
      finally { clearTimeout(routeTimeout); }
      if (requestId !== routeRequestId) return;
      if (!response.ok) throw new Error("Routing service returned HTTP " + response.status);
      var data = await response.json();
      if (requestId !== routeRequestId) return;
      if (!data.routes || !data.routes[0]) throw new Error("No route was returned for these stops");
      await waitForMapStyle();
      if (requestId !== routeRequestId) return;
      if (activeRouteController === routeController) activeRouteController = null;
      clearGuidanceUnavailable();
      var alternatives = data.routes.slice().sort(function (a, b) { return a.duration - b.duration; });
      var route = alternatives[0];
      session = {
        dest: finalDestination,
        stops: stops,
        waypoints: waypoints,
        route: route,
        coords: route.geometry.coordinates,
        steps: flattenRouteSteps(route),
        distance: route.distance,
        duration: route.duration,
        startedAt: Date.now(),
        altIndex: 0,
        alts: alternatives,
        pendingReveal: true,
        currentStep: 0,
        _spoken: {},
        breadcrumbs: []
      };
      window.__wnSession = session;
      document.body.classList.add("route-active");
      el("routebar").classList.add("show"); el("journey").classList.add("show"); el("maneuver").classList.add("show");
      el("eta").textContent = "…";
      el("routeSum").textContent = "Preparing navigation…";
      el("jLeft").textContent = "Get ready"; el("jEta").textContent = "Starting soon";
      el("maneuverText").textContent = "Fasten your seatbelts";
      window.__NOVANAV_ROUTE_STATUS = "ready";
      window.__NOVANAV_LAST_ROUTE_ERROR = "";
      status("Navigation started");
      sfx("navstart"); // Built-in tone respects the user's sound setting.
      follow = true; el("btnFollow").classList.add("on");
      drawRoute(session.coords);
      var bounds = new maplibregl.LngLatBounds();
      waypoints.forEach(function (point) { bounds.extend([point.lng, point.lat]); });
      map.fitBounds(bounds, { padding: { top: 150, right: 90, bottom: 190, left: 90 }, maxZoom: 16, duration: 900 });
      var routeSession = session;
      setTimeout(function () {
        if (!session || session !== routeSession) return;
        session.pendingReveal = false;
        el("eta").textContent = fmtDur(route.duration);
        el("routeSum").textContent = fmtDist(route.distance) + (stops.length ? " · via " + stops.length + " stops" : "") + " · " + finalDestination.name.split(",")[0];
        el("jLeft").textContent = fmtDist(route.distance) + " left";
        el("jEta").textContent = "ETA " + fmtDur(route.duration);
        status("");
      }, 1400);
    } catch (error) {
      if (requestId !== routeRequestId) return;
      if (activeRouteController === routeController) activeRouteController = null;
      window.__NOVANAV_ROUTE_STATUS = "unavailable";
      window.__NOVANAV_LAST_ROUTE_ERROR = String(error && error.message || error).slice(0, 180);
      status("Routing failed — check the connection or stop locations.");
      if (session) {
        session.pendingRouteChange = false;
        if (isReliableGuidanceFix(fix)) updateGuide(fix.lng, fix.lat);
        else setGuidanceUnavailable("Guidance temporarily unavailable — waiting for GPS");
      }
      sfx("error");
    }
  };
  function waitForMapStyle() {
    if (!map) return Promise.reject(new Error("Map is unavailable"));
    if (map.isStyleLoaded()) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        map.off("idle", onIdle);
        reject(new Error("Map style is still loading"));
      }, 12000);
      function onIdle() {
        if (settled) return;
        if (map.isStyleLoaded()) {
          settled = true; clearTimeout(timer); resolve();
        } else map.once("idle", onIdle);
      }
      map.once("idle", onIdle);
    });
  }
  function drawRoute(coords) {
    if (!map || !map.isStyleLoaded()) return false;
    var src = map.getSource("route");
    var geo = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
    if (src) src.setData(geo);
    else {
      map.addSource("route", { type: "geojson", data: geo, lineMetrics: true });
      map.addLayer({ id: "route-glow", type: "line", source: "route", paint: { "line-color": cfg.routeColor, "line-width": 14, "line-opacity": 0.25, "line-blur": 4 } });
      map.addLayer({ id: "route-line", type: "line", source: "route", paint: { "line-color": cfg.routeColor, "line-width": 6, "line-opacity": 0.95 } });
    }
    return true;
  }
  function closeTimeline() {
    var sheet = el("timelineSheet");
    if (!sheet) return;
    sheet.classList.remove("show");
    sheet.setAttribute("aria-hidden", "true");
  }
  function renderTimeline() {
    var list = el("timelineSteps");
    var summary = el("timelineSummary");
    if (!list || !session) return;
    var steps = session.steps || [];
    if (summary) {
      summary.textContent = (session.dest && session.dest.name ? session.dest.name.split(",")[0] : "Destination") +
        " · " + fmtDist(session.distance) + " · " + fmtDur(session.duration);
    }
    list.replaceChildren();
    if (!steps.length) {
      var empty = document.createElement("p");
      empty.className = "timeline-empty";
      empty.textContent = "No turn-by-turn steps were returned for this route.";
      list.appendChild(empty);
      return;
    }
    steps.forEach(function (step, index) {
      var maneuver = step.maneuver || {};
      var type = maneuver.type || "continue";
      var road = step.name || "";
      var title = window.NovaNavGuidance.normalizeManeuver(step).displayText;
      var row = document.createElement("article");
      row.className = "timeline-step" + (index < (session.currentStep || 0) ? " is-done" : "") +
        (index === (session.currentStep || 0) ? " is-current" : "");
      var marker = document.createElement("div");
      marker.className = "timeline-marker";
      marker.textContent = index < (session.currentStep || 0) ? "✓" : String(index + 1);
      var body = document.createElement("div");
      body.className = "timeline-copy";
      var heading = document.createElement("h3");
      heading.textContent = title;var detail = document.createElement("p");
      detail.textContent = road || (type === "arrive" ? "Destination" : "Follow the highlighted route");
      var distance = document.createElement("span");
      distance.className = "timeline-distance";
      distance.textContent = fmtDist(step.distance || 0);
      body.appendChild(heading);
      body.appendChild(detail);
      row.appendChild(marker);
      row.appendChild(body);
      row.appendChild(distance);
      list.appendChild(row);
    });
  }
  function openTimeline() {
    if (!session) { status("Start a route to view its journey timeline."); sfx("error"); return; }
    renderTimeline();
    var sheet = el("timelineSheet");
    if (sheet) {
      sheet.classList.add("show");
      sheet.setAttribute("aria-hidden", "false");
      sfx("tap");
    }
  }
  function updateTimelineProgress() {
    var rows = el("timelineSteps");
    if (!rows || !rows.children.length || !session) return;
    Array.prototype.forEach.call(rows.children, function (row, index) {
      row.classList.toggle("is-done", index < (session.currentStep || 0));
      row.classList.toggle("is-current", index === (session.currentStep || 0));
      var marker = row.querySelector(".timeline-marker");
      if (marker) marker.textContent = index < (session.currentStep || 0) ? "✓" : String(index + 1);
    });
  }
  function setSavedPlace(kind, item) {
    if (!item || !Number.isFinite(+item.lat) || !Number.isFinite(+(item.lng != null ? item.lng : item.lon))) { status("Choose a valid place first"); sfx("error"); return; }
    var value = placeSnapshot(item);
    value.name = item.name || (kind === "home" ? "Home" : "Work");
    value.savedAt = Date.now();
    if (!item.display_name && !item.extratags) value.source = "Device location";
    if (kind === "home") savedHome = value; else savedWork = value;
    saveHomeWork(); renderSavedShortcuts();
    status((kind === "home" ? "Home" : "Work") + " location saved with cached details"); sfx("ok");
  }
  function plannedStopDistance(a, b) {
    var latScale = 111320;
    var midLat = (Number(a.lat) + Number(b.lat)) / 2 * Math.PI / 180;
    var dy = (Number(a.lat) - Number(b.lat)) * latScale;
    var dx = (Number(a.lng != null ? a.lng : a.lon) - Number(b.lng != null ? b.lng : b.lon)) * latScale * Math.cos(midLat);
    return Math.hypot(dx, dy);
  }
  function savePlannedStopOrder() {
    savePlannedStops();
    renderPlannedStops();
  }
  function movePlannedStop(index, delta) {
    var next = index + delta;
    if (next < 0 || next >= plannedStops.length) return;
    var item = plannedStops.splice(index, 1)[0];
    plannedStops.splice(next, 0, item);
    savePlannedStopOrder();
  }
  function removePlannedStop(index) {
    if (index < 0 || index >= plannedStops.length) return;
    plannedStops.splice(index, 1);
    savePlannedStopOrder();
  }
  function addPlannedStop(item) {
    if (!item) return;
    var stop = placeSnapshot(item);
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) {
      status("This place does not have usable coordinates");
      sfx("error");
      return;
    }
    if (plannedStops.length >= 8) {
      status("A route can contain up to 8 planned stops");
      sfx("error");
      return;
    }
    if (plannedStops.some(function (existing) { return plannedStopDistance(existing, stop) < 30; })) {
      status("That place is already in your route plan");
      sfx("tap");
      return;
    }
    plannedStops.push(stop);
    savePlannedStopOrder();
    el("detail").classList.remove("show");
    openRouteStops();
    status("Added " + stop.name + " to your route plan");
    sfx("ok");
  }
  function renderPlannedStops() {
    var list = el("plannedStopsList");
    var summary = el("plannedStopsSummary");
    var start = el("btnStartPlannedRoute");
    var routeButton = el("btnRoutePlan");
    if (routeButton) routeButton.textContent = plannedStops.length ? "Stops " + plannedStops.length : "Stops";
    if (summary) summary.textContent = plannedStops.length
      ? plannedStops.length + " planned stop" + (plannedStops.length === 1 ? "" : "s") + " · drag to reorder · the last stop is your destination"
      : "Add places from their detail cards. Drag stops to reorder, or use the arrows.";
    if (start) start.disabled = plannedStops.length === 0 || !fix;
    if (!list) return;
    list.replaceChildren();
    var draggedIndex = null;
    plannedStops.forEach(function (stop, index) {
      var row = document.createElement("div");
      row.className = "planned-stop";
      row.draggable = true;
      row.setAttribute("aria-label", "Route stop " + (index + 1) + ": " + stop.name);
      var handle = document.createElement("span");
      handle.className = "planned-stop-handle";
      handle.textContent = "⋮⋮";
      handle.setAttribute("aria-hidden", "true");
      var copy = document.createElement("div");
      copy.className = "planned-stop-copy";
      var title = document.createElement("strong");
      title.textContent = (index + 1) + ". " + (stop.name || "Stop");
      var address = document.createElement("small");
      address.textContent = stop.display_name || "Saved place";
      copy.appendChild(title);
      copy.appendChild(address);
      var controls = document.createElement("div");
      controls.className = "planned-stop-controls";
      [["↑", -1, "Move stop up"], ["↓", 1, "Move stop down"]].forEach(function (entry) {
        var move = document.createElement("button");
        move.type = "button";
        move.textContent = entry[0];
        move.disabled = index + entry[1] < 0 || index + entry[1] >= plannedStops.length;
        move.setAttribute("aria-label", entry[2]);
        move.addEventListener("click", function () { movePlannedStop(index, entry[1]); });
        controls.appendChild(move);
      });
      var remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove " + (stop.name || "stop"));
      remove.addEventListener("click", function () { removePlannedStop(index); });
      controls.appendChild(remove);
      row.appendChild(handle);
      row.appendChild(copy);
      row.appendChild(controls);
      row.addEventListener("dragstart", function (event) {
        draggedIndex = index;
        row.classList.add("dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", String(index));
        }
      });
      row.addEventListener("dragover", function (event) { event.preventDefault(); });
      row.addEventListener("drop", function (event) {
        event.preventDefault();
        var from = draggedIndex;
        if (event.dataTransfer && event.dataTransfer.getData("text/plain") !== "") from = Number(event.dataTransfer.getData("text/plain"));
        if (Number.isInteger(from) && from >= 0 && from < plannedStops.length && from !== index) {
          var moved = plannedStops.splice(from, 1)[0];
          plannedStops.splice(index, 0, moved);
          savePlannedStopOrder();
        }
      });
      row.addEventListener("dragend", function () { draggedIndex = null; row.classList.remove("dragging"); });
      list.appendChild(row);
    });
  }
  function openRouteStops() {
    renderPlannedStops();
    el("routeStopsSheet").hidden = false;
  }
  function renderSavedShortcuts() {
    var h = el("btnHomeShortcut"), w = el("btnWorkShortcut");
    if (h) { h.textContent = savedHome ? "⌂ " + (savedHome.name || "Home").split(",")[0] : "⌂ Set Home"; h.classList.toggle("saved-place", !!savedHome); }
    if (w) { w.textContent = savedWork ? "▣ " + (savedWork.name || "Work").split(",")[0] : "▣ Set Work"; w.classList.toggle("saved-place", !!savedWork); }
  }
  function renderHistory() {
    var list = el("historyItems"); if (!list) return;
    list.replaceChildren();
    var groups = [
      { title: "Saved places", items: [savedHome && Object.assign({ kind: "saved", label: "Home" }, savedHome), savedWork && Object.assign({ kind: "saved", label: "Work" }, savedWork)].filter(Boolean) },
      { title: "Favourites", items: favs.slice(0, 20).map(function (x) { return Object.assign({ kind: "favourite" }, x, { label: x.name || "Favourite" }); }) },
      { title: "Recent searches", items: recents.slice(0, 20).map(function (x) { return { kind: "search", label: x.q, at: x.at }; }) },
      { title: "Past journeys", items: tripHistory.slice(0, 20).map(function (x) { return Object.assign({ kind: "trip" }, x, { label: x.name || "Journey" }); }) },
      { title: "Location timeline", items: locationTimeline.slice(-30).reverse().map(function (x) { return Object.assign({ kind: "point", label: "Recorded location" }, x); }) }
    ];
    var total = 0;
    groups.forEach(function (group) {
      if (!group.items.length) return;
      var heading = document.createElement("h3"); heading.className = "timeline-eyebrow"; heading.textContent = group.title; list.appendChild(heading);
      group.items.forEach(function (item) {
        total++;
        var row = document.createElement("div"); row.className = "history-item";
        var button = document.createElement("button"); button.type = "button";
        var strong = document.createElement("strong"); strong.textContent = item.label;
        var small = document.createElement("small");
        small.textContent = item.at ? new Date(item.at).toLocaleString() : (item.distance
          ? fmtDist(item.distance) + " · " + fmtDur(item.duration || 0) +
            (item.stops && item.stops.length ? " · via " + item.stops.length + " stops" : "") +
            (item.averageSpeed != null ? " · avg " + Math.round(item.averageSpeed) + " km/h · max " + Math.round(item.maxSpeed || 0) + " km/h" : "")
          : (item.lat != null ? Number(item.lat).toFixed(5) + ", " + Number(item.lng).toFixed(5) : "Saved on this device"));
        button.appendChild(strong); button.appendChild(small);
        button.onclick = function () {
          closeHistory();
          if (item.kind === "search") { el("q").value = item.label; search(item.label); }
          else if (item.kind === "trip" && item.lat != null) routeTo({ lat: +item.lat, lng: +item.lng, name: item.label, stops: Array.isArray(item.stops) ? item.stops : [] });
          else if (item.kind === "saved" || item.kind === "favourite") openDetail(item);
          else if (item.lat != null && map) map.flyTo({ center: [+item.lng, +item.lat], zoom: 16, duration: 850 });
          sfx("tap");
        };
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "history-remove";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + item.label);
        remove.onclick = function (event) {
          event.stopPropagation();
          removeHistoryItem(item);
        };
        row.appendChild(button);
        row.appendChild(remove);
        list.appendChild(row);
      });
    });
    if (!total) { var empty = document.createElement("p"); empty.className = "history-empty"; empty.textContent = "Your searches, saved places and journeys will appear here."; list.appendChild(empty); }
    var tripCount = tripHistory.length;
    var tripDistance = tripHistory.reduce(function (sum, trip) { return sum + Math.max(0, Number(trip.distance) || 0); }, 0);
    var tripDuration = tripHistory.reduce(function (sum, trip) { return sum + Math.max(0, Number(trip.duration) || 0); }, 0);
    var peakSpeed = tripHistory.reduce(function (max, trip) { return Math.max(max, Number(trip.maxSpeed) || 0); }, 0);
    var summary = el("historySummary");
    if (summary) summary.textContent = total + " saved items · " + tripCount + " trips · " + fmtDist(tripDistance) + " planned distance · " + fmtDur(tripDuration) + " estimated time · peak " + Math.round(peakSpeed) + " km/h · stored only on this device";
  }
  function removeHistoryItem(item) {
    if (!item) return;
    if (item.kind === "saved") {
      if (item.label === "Home") savedHome = null;
      if (item.label === "Work") savedWork = null;
      saveHomeWork();
    } else if (item.kind === "favourite") {
      var fi = favs.findIndex(function (x) { return x.at === item.at && x.name === item.name; });
      if (fi >= 0) favs.splice(fi, 1);
      saveFavs();
    } else if (item.kind === "search") {
      var ri = recents.findIndex(function (x) { return x.at === item.at && x.q === item.label; });
      if (ri >= 0) recents.splice(ri, 1);
      saveRecents();
    } else if (item.kind === "trip") {
      var ti = tripHistory.findIndex(function (x) { return x.startedAt === item.startedAt && x.endedAt === item.endedAt; });
      if (ti >= 0) tripHistory.splice(ti, 1);
      saveTrips();
    } else if (item.kind === "point") {
      var pi = locationTimeline.findIndex(function (x) { return x.at === item.at && x.lat === item.lat && x.lng === item.lng; });
      if (pi >= 0) locationTimeline.splice(pi, 1);
      saveTimeline();
    }
    renderSavedShortcuts();
    renderHistory();
    status("Item removed from this device");
    sfx("ok");
  }
  function openHistory() { renderHistory(); var sheet = el("historySheet"); if (sheet) { sheet.classList.add("show"); sheet.setAttribute("aria-hidden", "false"); sfx("tap"); } }
  function closeHistory() { var sheet = el("historySheet"); if (sheet) { sheet.classList.remove("show"); sheet.setAttribute("aria-hidden", "true"); } }
  var availableUpdate = null;
  function versionParts(value) { var m = String(value || "").match(/(\\d+)\\.(\\d+)\\.(\\d+)/); return m ? m.slice(1).map(Number) : [0,0,0]; }
  function compareVersion(a, b) { var x = versionParts(a), y = versionParts(b); for (var i=0;i<3;i++) if (x[i] !== y[i]) return x[i]-y[i]; return 0; }
  function showUpdateSheet() { var sheet = el("updateSheet"); if (sheet) { sheet.classList.add("show"); sheet.setAttribute("aria-hidden", "false"); } }
  function closeUpdateSheet() {
    var sheet = el("updateSheet");
    if (sheet) { sheet.classList.remove("show"); sheet.setAttribute("aria-hidden", "true"); }
    if (availableUpdate) { try { localStorage.setItem("wn_last_whats_new", availableUpdate.tag); } catch (e) {} }
  }
  async function checkForUpdates(openSheet) {
    if (openSheet) { showUpdateSheet(); el("updateStatus").textContent = "Checking GitHub for a newer APK…"; }
    try {
      var r = await fetch("https://api.github.com/repos/tuckerlowson-del/Wonder-Navigation/releases?per_page=10", { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error("GitHub release check failed");
      var releases = await r.json(), found = null;
      for (var i=0;i<releases.length;i++) {
        var rel = releases[i], tag = rel.tag_name || "";
        if (rel.draft || !rel.prerelease || !/^v\\d+\\.\\d+\\.\\d+$/.test(tag)) continue;
        var assets = rel.assets || [];
        var asset = assets.find(function (a) { return /NovaNav-DEV-BUILD-v\\d+\\.\\d+\\.\\d+\\.apk$/i.test(a.name || ""); }) ||
          assets.find(function (a) { return /Wonder-Navigation-DEV-BUILD-v\\d+\\.\\d+\\.\\d+\\.apk$/i.test(a.name || ""); });
        if (asset) { found = { tag: tag, url: asset.browser_download_url, name: asset.name, page: rel.html_url, notes: rel.body || "No release notes were published for this build." }; break; }
      }
      var installed = window.WonderNative && window.WonderNative.appVersion ? window.WonderNative.appVersion() : (document.querySelector(".build-tag") || {}).textContent || "0.0.0";
      if (!found || compareVersion(found.tag, installed) <= 0) {
        if (openSheet) { el("updateSummary").textContent = "You're up to date"; el("updateStatus").textContent = "Installed: " + installed + ". No newer APK is available."; el("btnDownloadUpdate").disabled = true; }
        return;
      }
      availableUpdate = found;
      var notes = el("releaseNotes");
      if (notes) notes.textContent = String(found.notes || "No release notes were published for this build.").replace(/^\s*#+\s*/gm, "").replace(/```[\s\S]*?```/g, "").trim();
      el("updateSummary").textContent = "New version available: DEV BUILD " + found.tag;
      el("updateStatus").textContent = "A newer APK is ready. Download it here, then tap Install. Android will ask you to confirm the update.";
      el("btnDownloadUpdate").disabled = false;
      if (window.WonderNative && window.WonderNative.hasDownloadedUpdate && window.WonderNative.hasDownloadedUpdate()) {
        el("btnInstallUpdate").hidden = false;
        el("updateStatus").textContent = "Update already downloaded. Tap Install update when you're ready.";
      } else el("btnInstallUpdate").hidden = true;
      if (openSheet) showUpdateSheet();
      var lastSeen = "";
      try { lastSeen = localStorage.getItem("wn_last_whats_new") || ""; } catch (e) {}
      if (!openSheet && lastSeen !== found.tag) showUpdateSheet();
    } catch (e) {
      if (openSheet) { el("updateSummary").textContent = "Could not check for updates"; el("updateStatus").textContent = "Check your internet connection and try again."; }
      console.warn("Update check failed", e);
    }
  }
  window.onNativeUpdateDownloaded = function () {
    if (el("updateStatus")) el("updateStatus").textContent = "Download complete. Tap Install update to open Android's installer.";
    if (el("btnInstallUpdate")) el("btnInstallUpdate").hidden = false;
    if (el("btnDownloadUpdate")) el("btnDownloadUpdate").disabled = false;
    showUpdateSheet(); sfx("ok");
  };
  window.onNativeUpdateFailed = function () { if (el("updateStatus")) el("updateStatus").textContent = "Download or install could not start. Please try again."; if (el("btnDownloadUpdate")) el("btnDownloadUpdate").disabled = false; sfx("error"); };
  window.onNativeUpdateIncompatible = function () { if (el("updateStatus")) el("updateStatus").textContent = "Android blocked this update because it was signed with a different app key. The project needs one stable signing key before in-place updates can work. Your current app has not been changed."; if (el("btnDownloadUpdate")) el("btnDownloadUpdate").disabled = false; sfx("error"); };
  window.openUpdateSheet = function () { showUpdateSheet(); checkForUpdates(true); };
  let updateGuide = function (lng, lat) {
    if (!session || !session.steps || session.pendingReveal) return;
    if (session.pendingRouteChange) {
      setGuidanceUnavailable("Recalculating route — guidance paused");
      return;
    }
    if (!isReliableGuidanceFix(fix)) {
      setGuidanceUnavailable("Guidance temporarily unavailable — waiting for a reliable GPS fix");
      return;
    }
    var routeDistance = distanceToRouteMeters(lng, lat, session.coords);
    if (!Number.isFinite(routeDistance) || routeDistance > Math.max(70, Number(fix.acc) * 2)) {
      setGuidanceUnavailable("Guidance temporarily unavailable — route position is uncertain");
      return;
    }
    clearGuidanceUnavailable();
    var steps = session.steps;
    var startAt = Math.max(0, session.currentStep || 0);
    var best = startAt, bestD = Infinity;
    var currentLeg = steps[startAt] ? steps[startAt]._legIndex : 0;
    for (var i = startAt; i < steps.length; i++) {
      if (steps[i]._legIndex !== currentLeg) break;
      var m = steps[i].maneuver; if (!m || !m.location) continue;
      var d = metersBetween(lng, lat, m.location[0], m.location[1]);
      if (d < bestD) { bestD = d; best = i; }
    }
    var candidate = steps[best];
    var candidateType = candidate && candidate.maneuver && candidate.maneuver.type || "";
    var candidateIsStopArrival = (candidateType === "arrive" || candidateType === "notification") &&
      session.stops && candidate._legIndex < session.stops.length;
    var idx = best;
    var candidateAlreadyAnnounced = session._spoken && Object.keys(session._spoken).some(function (key) {
      return key.indexOf(best + ":" + candidateType + ":") === 0;
    });
    var passRadius = Math.max(35, Math.min(60, Number(fix.acc) * 1.5));
    if (bestD < passRadius && best + 1 < steps.length &&
        (!candidateIsStopArrival || candidateAlreadyAnnounced)) idx = best + 1;
    session.currentStep = idx;
    updateTimelineProgress();
    var step = steps[idx];
    if (!step || !step.maneuver || !Array.isArray(step.maneuver.location)) {
      setGuidanceUnavailable("Guidance temporarily unavailable — route instruction is incomplete");
      return;
    }
    var dist = window.NovaNavGuidance.distanceToManeuverMeters({ lng: lng, lat: lat, acc: fix.acc }, steps, Math.max(0, startAt - 1), idx);
    if (!Number.isFinite(dist)) {
      setGuidanceUnavailable("Guidance temporarily unavailable — route distance is uncertain");
      return;
    }
    var maneuver = window.NovaNavGuidance.normalizeManeuver(step);
    var type = maneuver.type;
    var modifier = maneuver.modifier;
    var base = maneuver.instruction;
    var icon = maneuver.icon;
    var isIntermediateArrival = (type === "arrive" || type === "notification") &&
      session.stops && step._legIndex < session.stops.length;
    if (isIntermediateArrival) {
      var reachedStop = session.stops[step._legIndex];
      base = "You have reached " + (reachedStop && reachedStop.name || "your stop") + ". Continue to the next stop.";
      maneuver.displayText = base;
      maneuver.spokenText = base;
      icon = "◎";
    }
    el("maneuverDist").textContent = fmtDist(dist);
    el("maneuverText").textContent = maneuver.displayText;
    var maneuverIcon = el("maneuverIcon");
    if (maneuverIcon) maneuverIcon.textContent = icon;
    try {
      var rem = 0;
      for (var j = idx; j < steps.length; j++) rem += (steps[j].distance || 0);
      el("jLeft").textContent = fmtDist(rem) + " left";
      if (session.duration) {
        var frac = session.distance ? (rem / session.distance) : 1;
        el("jEta").textContent = "ETA " + fmtDur(session.duration * frac);
        el("eta").textContent = fmtDur(session.duration * frac);
      }
      var fill = el("jFill"); if (fill && session.distance) fill.style.width = Math.max(0, Math.min(100, (1 - rem / session.distance) * 100)) + "%";
    } catch (e) {}
    if (!session._spoken) session._spoken = {};
    var key = idx + ":" + type + ":" + modifier;
    function speechDistance(m) {
      if (cfg.units === "mi") return Math.max(50, Math.round(m / 160.934) * 0.1).toFixed(1) + " miles";
      return Math.max(20, Math.round(m / 25) * 25) + " metres";
    }
    var isArrival = type === "arrive" && !isIntermediateArrival;
    var bands = isArrival
      ? [{ max: 35, code: "arrive", maxDistance: 35 }]
      : window.NovaNavGuidance.promptBands(step, fix.speed || 0);
    for (var b = 0; b < bands.length; b++) {
      var band = bands[b];
      if (dist <= band.max) {
        var sk = key + ":" + band.code;
        if (!session._promptEffects) session._promptEffects = {};
        if (window.NovaNavGuidance.claimVoicePrompt(session, sk, cfg.voiceOn)) {
          var instruction = isArrival ? "You have arrived at your destination." : maneuver.spokenText;
          var phrase = band.code === "now" || isArrival ? instruction :
            "In " + speechDistance(dist) + ", " + instruction.charAt(0).toLowerCase() + instruction.slice(1);
          speak(phrase, "nav:" + key + ":" + band.code);
        }
        if (!session._promptEffects[sk]) {
          session._promptEffects[sk] = true;
          sfx(isArrival ? "arrive" : "turn");
        }
        break;
      }
    }
  };
  function applyMapVisuals() {
    if (!map || !map.isStyleLoaded()) return;
    try {
      var style = map.getStyle();
      var sourceId = map.getSource("openmaptiles") ? "openmaptiles" : "wn-openmaptiles";
      if (!map.getSource(sourceId)) {
        map.addSource(sourceId, { type: "vector", url: "https://tiles.openfreemap.org/planet" });
      }
      var firstSymbol = (style.layers || []).find(function (layer) {
        return layer.type === "symbol" && layer.layout && layer.layout["text-field"];
      });
      var beforeId = firstSymbol ? firstSymbol.id : undefined;
      var heightExpr = ["coalesce", ["to-number", ["get", "render_height"]], ["to-number", ["get", "height"]], ["*", ["to-number", ["get", "building:levels"], 3], 3], 9];
      var baseExpr = ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0];
      if (cfg.buildings3d && !map.getLayer("wn-buildings-3d")) {
        map.addLayer({
          id: "wn-buildings-3d",
          type: "fill-extrusion",
          source: sourceId,
          "source-layer": "building",
          minzoom: 14,
          filter: ["any", ["has", "render_height"], ["has", "height"], ["has", "building:levels"]],
          paint: {
            "fill-extrusion-color": [
              "interpolate", ["linear"], heightExpr,
              0, "#263c58", 12, "#2c6880", 35, "#348f9a", 80, "#65b6a1", 150, "#b5a46b", 240, "#e2c77c"
            ],
            "fill-extrusion-height": heightExpr,
            "fill-extrusion-base": baseExpr,
            "fill-extrusion-opacity": 0.94,
            "fill-extrusion-vertical-gradient": true
          }
        }, beforeId);
      } else if (!cfg.buildings3d && map.getLayer("wn-buildings-3d")) {
        map.removeLayer("wn-buildings-3d");
      } else if (map.getLayer("wn-buildings-3d")) {
        map.setPaintProperty("wn-buildings-3d", "fill-extrusion-opacity", 0.94);
      }
      if (cfg.buildingLabels && !map.getLayer("wn-building-labels")) {
        map.addLayer({
          id: "wn-building-labels",
          type: "symbol",
          source: sourceId,
          "source-layer": "building",
          minzoom: 16,
          filter: ["all", ["has", "name"], ["!=", ["get", "hide_3d"], true]],
          layout: {
            "text-field": ["coalesce", ["get", "name"], ["get", "name:en"]],
            "text-font": ["Noto Sans Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 16, 10, 19, 13],
            "text-anchor": "center",
            "text-max-width": 8,
            "text-allow-overlap": false
          },
          paint: {
            "text-color": "#f7f8fb",
            "text-halo-color": "rgba(16,24,36,0.95)",
            "text-halo-width": 1.5
          }
        }, beforeId);
      } else if (!cfg.buildingLabels && map.getLayer("wn-building-labels")) {
        map.removeLayer("wn-building-labels");
      }
    } catch (error) {
      console.warn("[Wonder Navigation] 3D map visuals unavailable for this style:", error);
    }
  }
  function hideMapLoading() {
    var ml = el("map-loading"); if (ml) ml.classList.add("hide");
  }
  function effectiveStyleId() {
    if (!cfg.autoNight || !["dark", "night", "bright", "liberty", "vector", "city3d", "demo"].includes(cfg.mapStyle)) return cfg.mapStyle;
    var hour = new Date().getHours();
    return hour >= 19 || hour < 6 ? "dark" : "bright";
  }
  function applyAutoNightStyle() {
    if (!map) return;
    var nextId = effectiveStyleId();
    if (window.__novanavEffectiveStyle === nextId) return;
    window.__novanavEffectiveStyle = nextId;
    map.setStyle(STYLES[nextId] || DARK_STYLE);
    map.once("style.load", function () {
      applyMapVisuals();
      if (session && session.coords) drawRoute(session.coords);
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) applyAutoNightStyle();
  });
  window.addEventListener("focus", applyAutoNightStyle);
  function startLocationWatch() {
    if (!navigator.geolocation) {
      var unavailablePlace = el("place");
      if (unavailablePlace) unavailablePlace.textContent = "Location unavailable";
      status("This device or WebView does not provide location services.");
      return;
    }
    if (locationWatchId !== null) navigator.geolocation.clearWatch(locationWatchId);
    locationWatchId = navigator.geolocation.watchPosition(function (p) {
      var place = el("place");
      if (place && /^(Locating…|Location permission needed|GPS unavailable|Waiting for GPS…)$/.test(place.textContent.trim())) {
        place.textContent = "Current location";
      }
      status("");
      onFix(p.coords.longitude, p.coords.latitude, p.coords.accuracy, p.coords.heading, p.coords.speed);
      if (!window._revDone) {
        window._revDone = true;
        reverse(p.coords.longitude, p.coords.latitude).then(function (name) {
          if (name) {
            var label = el("place");
            if (label) label.textContent = name.split(",")[0];
          }
        });
        weather(p.coords.latitude, p.coords.longitude);
      }
    }, function (error) {
      var place = el("place");
      if (error && error.code === 1) {
        if (place) place.textContent = "Location permission needed";
        status("Allow NovaNav to access your location, then tap the location button to retry.");
      } else if (error && error.code === 2) {
        if (place) place.textContent = "GPS unavailable";
        status("Location is unavailable. Turn on your phone's Location setting and try again.");
      } else {
        if (place) place.textContent = "Waiting for GPS…";
        status("Waiting for a GPS signal. Try again outdoors if the signal is weak.");
      }
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }

  window.onNativeLocationPermissionResult = function (granted) {
    if (granted) {
      startLocationWatch();
    } else {
      var place = el("place");
      if (place) place.textContent = "Location permission needed";
      status("Location permission was not granted. Tap the location button to retry or enable it in Android app settings.");
    }
  };

  function initMap() {
    if (typeof maplibregl === "undefined") { status("Map library missing"); return; }
    map = new maplibregl.Map({
      container: "map",
      style: STYLES[effectiveStyleId()] || DARK_STYLE,
      center: [28.0473, -26.2041],
      zoom: 12.5,
      pitch: cfg.pitch,
      attributionControl: true,
      fadeDuration: 0,
      maxTileCacheSize: 96,
      refreshExpiredTiles: false,
      renderWorldCopies: false,
      antialias: false
    });
    window.__wnMap = map;
    window.__novanavEffectiveStyle = effectiveStyleId();
    if (maplibregl.ScaleControl) map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left");
    map.on("contextmenu", function (event) {
      var point = { lat: event.lngLat.lat, lng: event.lngLat.lng };
      window.__novanavPinnedCoordinates = point;
      el("coordinateText").textContent = point.lat.toFixed(6) + ", " + point.lng.toFixed(6);
      el("coordinateSheet").hidden = false;
      if (window._coordinateMarker) window._coordinateMarker.remove();
      window._coordinateMarker = new maplibregl.Marker({ color: cfg.accentColor }).setLngLat([point.lng, point.lat]).addTo(map);
    });
    // The app has its own HUD controls; omit MapLibre's extra floating control panel.
    var mapReady = false;
    map.on("style.load", function () {
      applyMapVisuals();
      if (session && session.coords) drawRoute(session.coords);
    });
    map.on("load", function () {
      mapReady = true;
      hideMapLoading();
      status("");
      try { map.resize(); } catch (e) {}
      applyMapVisuals();
    });
    map.on("error", function (event) {
      var message = event && event.error && event.error.message ? event.error.message : "Unknown map error";
      console.warn("[NovaNav] Map error:", message);
      window.__NOVANAV_LAST_MAP_ERROR = String(message).slice(0, 180);
      if (!mapReady) status("Map is still loading. Check your internet connection.");
    });
    setTimeout(function () {
      if (!mapReady) {
        hideMapLoading();
        status("Map tiles are not responding. Check your internet connection and retry.");
      }
    }, 15000);
    startLocationWatch();
  }
  bind("form", "onsubmit", function (e) { e.preventDefault(); search(el("q").value); });
  if (el("q")) {
    el("q").addEventListener("focus", function () { scheduleSuggestions(el("q").value); });
    el("q").addEventListener("input", function () { scheduleSuggestions(el("q").value); });
    el("q").addEventListener("keydown", function (event) { if (event.key === "Escape") hideSuggestions(); });
  }
  bind("btnClear", "onclick", function () { el("q").value = ""; el("hits").classList.remove("show"); });
  var categoryContainer = el("cats");
  if (categoryContainer) {
    categoryContainer.querySelectorAll("button").forEach(function (b) {
      b.onclick = function () { search(b.getAttribute("data-q")); sfx("tap"); };
    });
  }
  function setSettingsTab(tab) {
    document.querySelectorAll(".settings-tab").forEach(function (button) { button.classList.toggle("active", button.dataset.tab === tab); });
    document.querySelectorAll(".settings-panel").forEach(function (panel) { panel.classList.toggle("active", panel.dataset.panel === tab); });
  }
  document.querySelectorAll(".settings-tab").forEach(function (button) {
    button.addEventListener("click", function () { setSettingsTab(button.dataset.tab); sfx("tap"); });
  });
  bind("btnCloseSettingsTop", "onclick", function () { el("btnCloseSettings").click(); });
  bind("btnSettings", "onclick", function () { fillVoices(); setSettingsTab("navigation"); el("settings").classList.add("show"); sfx("settings"); });
  function syncSettingsUI() {
    el("mapStyle").value = cfg.mapStyle;
    if (el("markerStyle")) el("markerStyle").value = cfg.markerStyle;
    el("routeColor").value = cfg.routeColor;
    el("accentColor").value = cfg.accentColor;
    el("units").value = cfg.units;
    el("pitch").value = String(cfg.pitch);
    el("pitchVal").textContent = cfg.pitch + "°";
    el("voiceOn").checked = cfg.voiceOn;
    syncVoiceButton();
    el("soundsOn").checked = cfg.soundsOn;
    el("voiceRate").value = String(cfg.voiceRate);
    el("autoNight").checked = cfg.autoNight;
    if (el("locationHistoryOn")) el("locationHistoryOn").checked = cfg.locationHistoryOn;
    if (el("buildings3d")) el("buildings3d").checked = cfg.buildings3d;
    if (el("buildingLabels")) el("buildingLabels").checked = cfg.buildingLabels;
    if (el("fuelConsumption")) el("fuelConsumption").value = String(cfg.fuelConsumption);
    if (el("fuelPriceZar")) el("fuelPriceZar").value = String(cfg.fuelPriceZar);
    if (el("searchRadiusKm")) el("searchRadiusKm").value = String(cfg.searchRadiusKm);
    el("tutorialAgain").checked = cfg.tut;
    if (el("aboutBuild")) el("aboutBuild").textContent = (document.querySelector(".build-tag") || {}).textContent || "DEV BUILD";
    if (el("aboutVersion")) {
      var installedVersion = window.WonderNative && window.WonderNative.appVersion ? window.WonderNative.appVersion() : "";
      el("aboutVersion").textContent = installedVersion || "Version unavailable in web preview";
    }
  }
  syncSettingsUI();
  bind("btnClearFavs", "onclick", function () {
    favs.splice(0, favs.length);
    recents.splice(0, recents.length);
    saveFavs();
    saveRecents();
    status("Favourites and recent searches cleared");
    sfx("ok");
  });
  bind("btnCloseSettings", "onclick", function () {
    var nextStyle = el("mapStyle").value;
    var nextAutoNight = el("autoNight").checked;
    var styleChanged = nextStyle !== cfg.mapStyle || nextAutoNight !== cfg.autoNight;
    var nextBuildings3d = el("buildings3d") ? el("buildings3d").checked : cfg.buildings3d;
    var nextBuildingLabels = el("buildingLabels") ? el("buildingLabels").checked : cfg.buildingLabels;
    var visualsChanged = nextBuildings3d !== cfg.buildings3d || nextBuildingLabels !== cfg.buildingLabels;
    cfg.buildings3d = nextBuildings3d;
    cfg.buildingLabels = nextBuildingLabels;
    cfg.mapStyle = nextStyle;
    cfg.markerStyle = el("markerStyle") ? el("markerStyle").value : cfg.markerStyle;
    cfg.locationHistoryOn = el("locationHistoryOn") ? el("locationHistoryOn").checked : cfg.locationHistoryOn;
    cfg.routeColor = el("routeColor").value;
    cfg.accentColor = el("accentColor").value;
    cfg.units = el("units").value;
    cfg.pitch = +el("pitch").value;
    cfg.voiceOn = el("voiceOn").checked;
    cfg.soundsOn = el("soundsOn").checked;
    cfg.voiceRate = +el("voiceRate").value;
    cfg.voiceURI = el("voiceSel").value;
    cfg.fuelConsumption = Math.max(3, Math.min(30, Number(el("fuelConsumption").value) || 8));
    cfg.fuelPriceZar = Math.max(1, Math.min(80, Number(el("fuelPriceZar").value) || 24.5));
    cfg.searchRadiusKm = [1, 3, 5, 10, 25].includes(Number(el("searchRadiusKm").value)) ? Number(el("searchRadiusKm").value) : 3;
    cfg.autoNight = nextAutoNight;
    cfg.tut = el("tutorialAgain").checked;
    applyAccent();
    if (styleChanged && map) {
      var effectiveId = effectiveStyleId();
      window.__novanavEffectiveStyle = effectiveId;
      map.setStyle(STYLES[effectiveId] || DARK_STYLE);
      map.once("style.load", function () {
        applyMapVisuals();
        if (session && session.coords) drawRoute(session.coords);
      });
    } else if (visualsChanged && map) {
      applyMapVisuals();
    }
    if (map && map.getLayer("route-line")) {
      map.setPaintProperty("route-line", "line-color", cfg.routeColor);
      if (map.getLayer("route-glow")) map.setPaintProperty("route-glow", "line-color", cfg.routeColor);
    }
    save();
    if (fix) setPuck(fix.lng, fix.lat, fix.heading);
    el("settings").classList.remove("show");
  });
  bind("btnLocate", "onclick", function () {
    if (fix && map) {
      map.flyTo({ center: [fix.lng, fix.lat], zoom: 16, duration: 800 });
      return;
    }
    if (window.WonderNative && typeof window.WonderNative.requestLocationPermission === "function") {
      window.WonderNative.requestLocationPermission();
    }
    startLocationWatch();
    status("Requesting location access and waiting for a GPS fix…");
  });
  bind("btnNorth", "onclick", function () { if (map) map.easeTo({ bearing: 0, duration: 500 }); });
  bind("btnFollow", "onclick", function () { follow = !follow; el("btnFollow").classList.toggle("on", follow); });
  bind("btn3d", "onclick", function () { use3d = !use3d; el("btn3d").classList.toggle("on", use3d); if (map) map.easeTo({ pitch: use3d ? cfg.pitch : 0, duration: 600 }); });
  bind("btnVoice", "onclick", function () {
    cfg.voiceOn = !cfg.voiceOn;
    if (!cfg.voiceOn) cancelSpeech();
    syncVoiceButton();
    save();
    sfx("ok");
    if (cfg.voiceOn) speak("Voice on", "voice-toggle-on");
  });
  if (el("voiceOn")) el("voiceOn").addEventListener("change", function () {
    var wasOn = cfg.voiceOn;
    cfg.voiceOn = el("voiceOn").checked;
    if (wasOn && !cfg.voiceOn) cancelSpeech();
    syncVoiceButton();
    save();
  });
  bind("btnEnd", "onclick", function () {
    routeRequestId++;
    if (activeRouteController) activeRouteController.abort();
    activeRouteController = null;
    cancelSpeech();
    clearGuidanceUnavailable();
    if (session) { tripHistory.unshift({
        name: session.dest && session.dest.name || "Destination",
        lat: session.dest && session.dest.lat,
        lng: session.dest && session.dest.lng,
        stops: (session.stops || []).map(function (stop) {
          return { name: stop.name, lat: stop.lat, lng: stop.lng, display_name: stop.display_name || "" };
        }),
        startedAt: session.startedAt,
        endedAt: Date.now(),
        distance: session.distance,
        duration: session.duration
      }); saveTrips(); }
    session = null; window.__wnSession = null;
    document.body.classList.remove("route-active");
    el("routebar").classList.remove("show"); el("journey").classList.remove("show"); el("maneuver").classList.remove("show");
    try { if (map.getLayer("route-line")) map.removeLayer("route-line"); if (map.getLayer("route-glow")) map.removeLayer("route-glow"); if (map.getSource("route")) map.removeSource("route"); } catch (e) {}
    sfx("arrive");
    speak("Navigation ended");
  });
  bind("btnTimeline", "onclick", openTimeline);
  bind("btnCloseTimeline", "onclick", closeTimeline);
  if (el("timelineSheet")) {
    el("timelineSheet").addEventListener("click", function (event) {
      if (event.target === el("timelineSheet")) closeTimeline();
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeTimeline();
  });
  bind("btnOverview", "onclick", function () {
    if (!session || !map) return;
    var b = new maplibregl.LngLatBounds();
    session.coords.forEach(function (c) { b.extend(c); });
    map.fitBounds(b, { padding: 80, duration: 1000 });
  });
  renderSavedShortcuts();
  document.addEventListener("click", function (event) {
    var button = event.target && event.target.closest ? event.target.closest("button") : null;
    if (button && !button.disabled && Date.now() - lastSfxAt > 100) sfx("tap");
  });
  try { initMap(); } catch (e) { status("Map error"); hideMapLoading(); }
  setTimeout(function () { try { runStartupSequence(); } catch (e) { try { hideSplash(); } catch (x) {} } }, 300);
  setTimeout(function () { checkForUpdates(false); }, 2600);

  // Stage 3 — driving intelligence. Never infer a speed limit when road data is absent.
  var wn3 = { lastLimitAt: 0, lastLimitPoint: null, limitKmh: null, limitRoad: "", warningAt: 0, rerouteCount: 0, speedSamples: 0, speedTotal: 0, maxSpeed: 0 };
  function wn3LimitNumber(value) {
    var m = String(value || "").match(/^\s*(\d+(?:\.\d+)?)\s*(mph|km\/h|kph)?\s*$/i);
    if (!m) return null;
    var n = Number(m[1]); if (/mph/i.test(m[2] || "")) n *= 1.60934;
    return n > 0 && n < 200 ? Math.round(n) : null;
  }
  async function wn3LookupLimit() {
    if (!fix || Date.now() - wn3.lastLimitAt < 25000) return;
    if (wn3.lastLimitPoint && metersBetween(wn3.lastLimitPoint.lng, wn3.lastLimitPoint.lat, fix.lng, fix.lat) < 120) return;
    wn3.lastLimitAt = Date.now(); wn3.lastLimitPoint = { lng: fix.lng, lat: fix.lat };
    try {
      var q = '[out:json][timeout:8];way(around:120,' + fix.lat + ',' + fix.lng + ')["highway"]["maxspeed"];out center tags 40;';
      var response = await fetch("https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(q), { signal: AbortSignal.timeout(9000) });
      if (!response.ok) throw new Error("speed data unavailable");
      var data = await response.json(), ways = (data.elements || []).map(function (w) {
        var center = w.center || {};
        return { limit: wn3LimitNumber(w.tags && w.tags.maxspeed), name: (w.tags && w.tags.name) || "", distance: center.lat != null ? metersBetween(fix.lng, fix.lat, center.lon, center.lat) : Infinity };
      }).filter(function (w) { return w.limit != null; }).sort(function (a,b) { return a.distance-b.distance; });
      if (ways.length && ways[0].distance < 350) { wn3.limitKmh = ways[0].limit; wn3.limitRoad = ways[0].name; }
      else { wn3.limitKmh = null; wn3.limitRoad = ""; }
      wn3RenderLimit();
    } catch (e) { wn3.limitKmh = null; wn3RenderLimit(); }
  }
  function wn3RenderLimit() {
    var node = el("speedLimitMeta"); if (!node) return;
    if (wn3.limitKmh == null) { node.textContent = "Limit: unavailable"; node.classList.remove("over-limit"); return; }
    var unit = cfg.units === "mi" ? "mph" : "km/h";
    var shown = cfg.units === "mi" ? Math.round(wn3.limitKmh / 1.60934) : wn3.limitKmh;
    node.textContent = "Limit " + shown + " " + unit + (wn3.limitRoad ? " · " + wn3.limitRoad : "");
  }
  function wn3Alert(speedKmh) {
    if (!cfg.speedWarningOn || wn3.limitKmh == null || speedKmh <= wn3.limitKmh + cfg.speedWarningThreshold) return;
    if (Date.now() - wn3.warningAt < 12000) return;
    wn3.warningAt = Date.now();
    var node = el("speedLimitMeta");
    if (node) { node.textContent = Math.round(speedKmh - wn3.limitKmh) + " km/h above limit"; node.classList.add("over-limit"); }
    if (cfg.speedWarningSound) sfx("error");
    if (cfg.speedWarningVibration && navigator.vibrate) { try { navigator.vibrate(120); } catch (e) {} }
    speak("Slow down, be cautious.");
  }
  window.__wnStage3UpdateSpeed = function (speedMps, accuracy) {
    var speedKmh = Math.max(0, speedMps * 3.6);
    if (session && !session.pendingReveal && speedKmh > 3) {
      wn3.speedSamples++; wn3.speedTotal += speedKmh; wn3.maxSpeed = Math.max(wn3.maxSpeed, speedKmh);
      session._wn3Stats = { samples: wn3.speedSamples, total: wn3.speedTotal, max: wn3.maxSpeed };
    }
    var stats = el("speedStats");
    if (stats) {
      var avg = wn3.speedSamples ? wn3.speedTotal / wn3.speedSamples : 0;
      var cvt = function (v) { return Math.round(cfg.units === "mi" ? v / 1.60934 : v); };
      var unit = cfg.units === "mi" ? "mph" : "km/h";
      stats.textContent = session ? "Avg " + cvt(avg) + " · Max " + cvt(wn3.maxSpeed) + " " + unit : "GPS ±" + Math.round(accuracy) + " m";
    }
    if (wn3.limitKmh != null) wn3Alert(speedKmh);
    wn3LookupLimit();
    if (wn3.limitKmh == null) wn3RenderLimit();
  };
  function wn3RenderRouteOptions() {
    var panel = el("routeOptions"), button = el("btnAltRoute");
    if (!panel || !button) return;
    var alternatives = session && Array.isArray(session.alts) ? session.alts : [];
    if (alternatives.length < 2) {
      panel.replaceChildren();
      panel.hidden = true;
      button.hidden = true;
      button.setAttribute("aria-expanded", "false");
      return;
    }
    var fastest = Math.min.apply(null, alternatives.map(function (r) { return Number(r.duration) || Infinity; }));
    var shortest = Math.min.apply(null, alternatives.map(function (r) { return Number(r.distance) || Infinity; }));
    panel.replaceChildren();
    alternatives.forEach(function (route, index) {
      var option = document.createElement("button");
      option.type = "button";
      option.className = "route-option" + (index === session.altIndex ? " active" : "");
      var labels = [];
      if (route.duration === fastest) labels.push("Fastest");
      if (route.distance === shortest) labels.push("Shortest");
      var title = labels.length ? labels.join(" · ") : "Alternative " + (index + 1);
      option.textContent = title + " — " + fmtDist(route.distance) + " · " + fmtDur(route.duration);
      option.setAttribute("aria-pressed", index === session.altIndex ? "true" : "false");
      option.addEventListener("click", function () { wn3SelectRoute(index); });
      panel.appendChild(option);
    });
    button.hidden = false;
    button.textContent = "Compare routes (" + alternatives.length + ")";
  }
  function wn3SelectRoute(index) {
    if (!session || !session.alts || !session.alts[index]) return;
    routeRequestId++;
    if (activeRouteController) activeRouteController.abort();
    activeRouteController = null;
    cancelSpeech();
    session.pendingRouteChange = false;
    session.altIndex = index;
    var route = session.alts[index];
    session.route = route;
    session.coords = route.geometry.coordinates;
    session.steps = flattenRouteSteps(route);
    session.distance = route.distance;
    session.duration = route.duration;
    session.currentStep = 0;
    session._spoken = {};
    drawRoute(session.coords);
    renderTimeline();
    el("routeSum").textContent = fmtDist(route.distance) + (session.stops && session.stops.length ? " · via " + session.stops.length + " stops" : "") + " · " + (session.dest.name || "Destination").split(",")[0];
    el("eta").textContent = fmtDur(route.duration);
    el("jLeft").textContent = fmtDist(route.distance) + " left";
    el("jEta").textContent = "ETA " + fmtDur(route.duration);
    var panel = el("routeOptions");
    if (panel) panel.hidden = true;
    var button = el("btnAltRoute");
    if (button) button.setAttribute("aria-expanded", "false");
    wn3RenderRouteOptions();
    if (window.__NOVANAV_REFRESH_FUEL) window.__NOVANAV_REFRESH_FUEL();
    clearGuidanceUnavailable();
    if (isReliableGuidanceFix(fix)) updateGuide(fix.lng, fix.lat);
    else setGuidanceUnavailable("Guidance temporarily unavailable — waiting for a reliable GPS fix");
  }
  function sameJourney(previous, next) {
    if (!previous || !previous.dest || !next || !next.dest) return false;
    if (plannedStopDistance(previous.dest, next.dest) > 20) return false;
    var before = previous.stops || [], after = next.stops || [];
    if (before.length !== after.length) return false;
    for (var i = 0; i < before.length; i++) if (plannedStopDistance(before[i], after[i]) > 20) return false;
    return true;
  }
  var wn3RouteTo = routeTo;
  routeTo = async function (dest) {
    var previous = session;
    await wn3RouteTo(dest);
    if (!session) return;
    if (!session.pendingReveal) {
      if (sameJourney(previous, session)) {
        session.startedAt = previous.startedAt;
        if (previous._wn3Stats) session._wn3Stats = previous._wn3Stats;
      }
      wn3RenderRouteOptions();
    } else setTimeout(function () {
      if (session) wn3RenderRouteOptions();
    }, 1550);
  };
  bind("btnAltRoute", "onclick", function () {
    var panel = el("routeOptions"), button = el("btnAltRoute");
    if (!panel || !session || !session.alts || session.alts.length < 2) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) wn3RenderRouteOptions();
    button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
  });
  var wn3OnFix = onFix;
  onFix = function (lng, lat, acc, heading, speed) {
    wn3OnFix(lng, lat, acc, heading, speed);
    if (!session || session.pendingReveal || !fix || !isReliableGuidanceFix(fix)) return;
    var coords = session.coords || [], nearest = Infinity;
    for (var i = 0; i < coords.length; i += Math.max(1, Math.floor(coords.length / 120))) nearest = Math.min(nearest, metersBetween(fix.lng, fix.lat, coords[i][0], coords[i][1]));
    if (nearest > 110) wn3.rerouteCount++; else wn3.rerouteCount = 0;
    if (wn3.rerouteCount >= 3 && Date.now() - (session.lastRerouteAt || 0) > 30000) {
      var destination = session.dest; session.lastRerouteAt = Date.now(); wn3.rerouteCount = 0;
      status("You left the route · recalculating…"); routeTo(destination);
    }
  };
  if (el("speedWarningThreshold")) el("speedWarningThreshold").value = String(cfg.speedWarningThreshold);
  if (el("speedWarningOn")) el("speedWarningOn").checked = cfg.speedWarningOn;
  if (el("speedWarningSound")) el("speedWarningSound").checked = cfg.speedWarningSound;
  if (el("speedWarningVibration")) el("speedWarningVibration").checked = cfg.speedWarningVibration;
  if (el("vehicleProfile")) el("vehicleProfile").value = cfg.vehicleProfile;
  ["speedWarningThreshold","speedWarningOn","speedWarningSound","speedWarningVibration","vehicleProfile"].forEach(function (id) {
    var node = el(id); if (!node) return;
    node.addEventListener("change", function () {
      cfg.speedWarningThreshold = Number(el("speedWarningThreshold").value) || 6;
      cfg.speedWarningOn = el("speedWarningOn").checked; cfg.speedWarningSound = el("speedWarningSound").checked;
      cfg.speedWarningVibration = el("speedWarningVibration").checked; cfg.vehicleProfile = el("vehicleProfile").value; save();
    });
  });
  var wn3End = el("btnEnd") && el("btnEnd").onclick;
  if (el("btnEnd") && wn3End) el("btnEnd").onclick = function () {
    var avg = wn3.speedSamples ? wn3.speedTotal / wn3.speedSamples : 0, max = wn3.maxSpeed;
    wn3End(); if (tripHistory.length) { tripHistory[0].averageSpeed = avg; tripHistory[0].maxSpeed = max; saveTrips(); } wn3.speedSamples = 0; wn3.speedTotal = 0; wn3.maxSpeed = 0; wn3.rerouteCount = 0;
    var node = el("speedStats"); if (node) node.textContent = "Trip ended · Avg " + Math.round(avg) + " · Max " + Math.round(max) + " km/h";
    var alt = el("btnAltRoute"); if (alt) alt.hidden = true;
  };
  wn3RenderLimit();
  setInterval(function () {
    if (!session || session.pendingReveal || session.pendingRouteChange) return;
    if (!isReliableGuidanceFix(fix)) setGuidanceUnavailable("Guidance temporarily unavailable — waiting for a reliable GPS fix");
  }, 2000);

  // Stage 4 — shared road safety reports.
  var WN4_API="https://wonder-navigation-reports.tuckerlowson.workers.dev",wn4Reports=[],wn4Markers=[],wn4DeviceId="",wn4LastFetch=0,wn4Busy=false;
  var wn4Labels={pothole:"Pothole",flood:"Flooding",accident:"Accident",roadwork:"Roadworks",danger:"Dangerous road",traffic:"Traffic disruption",closure:"Road closure"};
  function wn4Device(){if(wn4DeviceId)return wn4DeviceId;try{wn4DeviceId=localStorage.getItem("wn_report_device")||"";if(!wn4DeviceId){wn4DeviceId=crypto.randomUUID();localStorage.setItem("wn_report_device",wn4DeviceId);}}catch(e){wn4DeviceId=crypto.randomUUID();}return wn4DeviceId;}
  function wn4Ago(t){var m=Math.max(0,Math.floor((Date.now()/1000-Number(t||0))/60));return m<1?"Just now":m<60?m+" min ago":m<1440?Math.floor(m/60)+" hr ago":Math.floor(m/1440)+" days ago";}
  function wn4Expiry(t){var h=Math.max(0,Math.ceil((Number(t||0)-Date.now()/1000)/3600));return h<1?"Expires soon":h<24?"Expires in "+h+"h":"Expires in "+Math.ceil(h/24)+"d";}
  function wn4ClearMarkers(){wn4Markers.forEach(function(m){try{m.remove();}catch(e){}});wn4Markers=[];}
  function wn4DrawMarkers(){wn4ClearMarkers();if(!map||typeof maplibregl==="undefined")return;wn4Reports.forEach(function(r){var n=document.createElement("button");n.type="button";n.className="wn4-report-pin wn4-"+r.type;n.textContent=r.type==="flood"?"≈":r.type==="closure"?"×":r.type==="roadwork"?"⚒":"!";n.setAttribute("aria-label",wn4Labels[r.type]||"Road report");n.onclick=function(){wn4OpenPanel();var card=el("wn4-report-"+r.id);if(card)card.scrollIntoView({behavior:"smooth",block:"center"});};wn4Markers.push(new maplibregl.Marker({element:n,anchor:"bottom"}).setLngLat([Number(r.lon),Number(r.lat)]).addTo(map));});}
  function wn4RenderList(){var list=el("wn4List");if(!list)return;if(!wn4Reports.length){list.innerHTML='<div class="wn4-empty">No active community reports nearby. Old reports expire automatically.</div>';return;}list.innerHTML=wn4Reports.map(function(r){var desc=r.description?'<p>'+escapeHtml(r.description)+'</p>':"",dist=fix?fmtDist(metersBetween(fix.lng,fix.lat,Number(r.lon),Number(r.lat))):"";return '<article class="wn4-report-card" id="wn4-report-'+escapeHtml(r.id)+'"><div class="wn4-card-top"><strong>'+escapeHtml(wn4Labels[r.type]||"Road report")+'</strong><span>'+escapeHtml(wn4Ago(r.created_at))+'</span></div>'+desc+'<div class="wn4-card-meta">'+escapeHtml(dist)+' away · '+escapeHtml(wn4Expiry(r.expires_at))+'</div><div class="wn4-votes"><button type="button" data-report="'+escapeHtml(r.id)+'" data-vote="1">▲ Confirm '+Number(r.upvotes||0)+'</button><button type="button" data-report="'+escapeHtml(r.id)+'" data-vote="-1">▼ Not accurate '+Number(r.downvotes||0)+'</button></div><small class="wn4-source">Community report · not an official alert</small></article>';}).join("");list.querySelectorAll("button[data-report]").forEach(function(b){b.onclick=function(){wn4Vote(b.dataset.report,Number(b.dataset.vote));};});}
  async function wn4LoadReports(force){if(wn4Busy||!map)return;if(!force&&Date.now()-wn4LastFetch<45000)return;var c=fix?{lat:fix.lat,lon:fix.lng}:{lat:map.getCenter().lat,lon:map.getCenter().lng};if(!c||!Number.isFinite(Number(c.lat))||!Number.isFinite(Number(c.lon)))return;wn4Busy=true;try{var r=await fetch(WN4_API+"/reports?lat="+encodeURIComponent(c.lat)+"&lon="+encodeURIComponent(c.lon)+"&radius=10000",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error("Reports HTTP "+r.status);var data=await r.json();wn4Reports=(data.reports||[]).filter(function(x){return Number.isFinite(Number(x.lat))&&Number.isFinite(Number(x.lon))&&metersBetween(Number(c.lon),Number(c.lat),Number(x.lon),Number(x.lat))<=10000;});wn4LastFetch=Date.now();wn4RenderList();wn4DrawMarkers();var count=el("wn4Count");if(count)count.textContent=wn4Reports.length+" active nearby";}catch(e){console.warn("[Wonder Navigation] Reports unavailable:",e);var list=el("wn4List");if(list&&!wn4Reports.length)list.innerHTML='<div class="wn4-empty">Community reports could not load. Check your connection and refresh.</div>';}finally{wn4Busy=false;}}
  function wn4OpenPanel(){var p=el("wn4Panel");if(!p)return;p.classList.add("show");p.setAttribute("aria-hidden","false");if(fix){el("wn4Lat").value=String(fix.lat);el("wn4Lon").value=String(fix.lng);}wn4LoadReports(true);}
  function wn4ClosePanel(){var p=el("wn4Panel");if(p){p.classList.remove("show");p.setAttribute("aria-hidden","true");}}
  bind("btnRoadReports","onclick",wn4OpenPanel);bind("wn4Close","onclick",wn4ClosePanel);bind("wn4Refresh","onclick",function(){wn4LoadReports(true);});
  bind("wn4UseMapCenter","onclick",function(){if(!map)return;var c=map.getCenter();el("wn4Lat").value=String(c.lat);el("wn4Lon").value=String(c.lng);el("wn4Location").textContent="Report location: map centre";});
  bind("wn4UseMyLocation","onclick",function(){if(!fix){status("Waiting for GPS location…");return;}el("wn4Lat").value=String(fix.lat);el("wn4Lon").value=String(fix.lng);el("wn4Location").textContent="Report location: current GPS position";});
  bind("wn4Form","onsubmit",async function(e){e.preventDefault();var type=el("wn4Type").value,lat=Number(el("wn4Lat").value),lon=Number(el("wn4Lon").value),description=el("wn4Description").value.trim(),button=el("wn4Submit");if(!Number.isFinite(lat)||!Number.isFinite(lon)){status("Choose a report location first");return;}button.disabled=true;button.textContent="Submitting…";try{var r=await fetch(WN4_API+"/reports",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({type:type,lat:lat,lon:lon,description:description,deviceId:wn4Device()}),signal:AbortSignal.timeout(10000)});var data=await r.json();if(!r.ok)throw new Error(data.error||"Could not submit report");el("wn4Description").value="";status("Road report submitted · expires automatically");wn4LastFetch=0;await wn4LoadReports(true);}catch(error){status(error.message||"Report could not be submitted");}finally{button.disabled=false;button.textContent="Submit report";}});
  async function wn4Vote(id,vote){try{var r=await fetch(WN4_API+"/reports/"+encodeURIComponent(id)+"/vote",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({vote:vote,deviceId:wn4Device()}),signal:AbortSignal.timeout(9000)});var data=await r.json();if(!r.ok)throw new Error(data.error||"Vote failed");if(data.alreadyVoted){status("You have already voted on this report");return;}wn4LastFetch=0;await wn4LoadReports(true);}catch(e){status(e.message||"Could not record vote");}}
  if(map)map.on("moveend",function(){if(el("wn4Panel")&&el("wn4Panel").classList.contains("show"))wn4LoadReports(false);});
  var wn4PreviousOnFix=onFix;onFix=function(lng,lat,acc,heading,speed){wn4PreviousOnFix(lng,lat,acc,heading,speed);if(el("wn4Panel")&&el("wn4Panel").classList.contains("show"))wn4LoadReports(false);};
  bind("wn4Official","onclick",function(){window.open("https://www.i-traffic.co.za/region/Gauteng","_blank","noopener");});
  wn4Device();

  // Small public bridge for optional feature modules loaded after the core app.
  window.__NOVANAV_CFG = cfg;
  window.__NOVANAV_SAVE_SETTINGS = save;
  window.__NOVANAV_SPEAK = speak;
  window.__NOVANAV_REFRESH_FUEL = function () {
    if (window.__NOVANAV_FUEL_REFRESH) window.__NOVANAV_FUEL_REFRESH();
  };
})();
