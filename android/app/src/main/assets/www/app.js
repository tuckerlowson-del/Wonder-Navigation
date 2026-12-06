(function () {
  const OSRM = "https://router.project-osrm.org";
  const NOM = "https://nominatim.openstreetmap.org";
  const STYLES = {
    dark: "https://tiles.openfreemap.org/styles/dark",
    liberty: "https://tiles.openfreemap.org/styles/liberty",
    fiord: "https://tiles.openfreemap.org/styles/fiord",
    positron: "https://tiles.openfreemap.org/styles/positron",
    bright: "https://tiles.openfreemap.org/styles/bright",
    demo: "https://demotiles.maplibre.org/style.json"
  };
  const FALLBACK_STYLES = [
    "https://tiles.openfreemap.org/styles/dark",
    "https://tiles.openfreemap.org/styles/liberty",
    "https://demotiles.maplibre.org/style.json"
  ];
  const S = JSON.parse(localStorage.getItem("wn_settings") || "{}");
  const favs = JSON.parse(localStorage.getItem("wn_favs") || "[]");
  const recents = JSON.parse(localStorage.getItem("wn_recents") || "[]");
  const cfg = {
    mapStyle: S.mapStyle || "dark",
    routeColor: S.routeColor || "#f0c35c",
    accentColor: S.accentColor || "#e8b84a",
    units: S.units || "km",
    voiceOn: S.voiceOn !== false,
    soundsOn: S.soundsOn !== false,
    voiceRate: S.voiceRate || 1,
    voiceURI: S.voiceURI || "",
    pitch: S.pitch != null ? S.pitch : 58,
    autoNight: S.autoNight !== false,
    tut: S.tut !== false
  };
  const save = () => localStorage.setItem("wn_settings", JSON.stringify(cfg));
  const saveFavs = () => localStorage.setItem("wn_favs", JSON.stringify(favs));
  const saveRecents = () => localStorage.setItem("wn_recents", JSON.stringify(recents.slice(0, 20)));
  const el = (id) => document.getElementById(id);
  function bind(id, event, fn) { var n = el(id); if (n) n[event] = fn; }
  const status = (m) => { const s = el("status"); if (s) s.textContent = m || ""; };
  let map, marker, follow = true, use3d = true, fix = null, session = null, lastSpoken = "", animId = 0;
  let currentDetail = null;
  let audioCtx = null;
  function applyAccent() {
    document.documentElement.style.setProperty("--accent", cfg.accentColor);
    document.documentElement.style.setProperty("--route", cfg.routeColor);
  }
  applyAccent();
  function beep(freq, dur, type, gain) {
    freq = freq || 440; dur = dur || 0.06; type = type || "sine"; gain = gain || 0.04;
    if (!cfg.soundsOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = gain;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  function pickFemaleVoice() {
    try {
      if (!window.speechSynthesis) return null;
      const voices = speechSynthesis.getVoices() || [];
      const prefer = [/female/i, /woman/i, /zira/i, /samantha/i, /karen/i, /moira/i, /tessa/i, /fiona/i, /victoria/i, /hazel/i, /susan/i, /linda/i];
      for (let i = 0; i < prefer.length; i++) {
        const v = voices.find((x) => prefer[i].test(x.name) || prefer[i].test(x.voiceURI));
        if (v) return v;
      }
      const en = voices.filter((v) => /en/i.test(v.lang));
      return en.find((v) => /google/i.test(v.name)) || en[0] || voices[0] || null;
    } catch (e) { return null; }
  }
  function playIntroTheme() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 4200);
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        try { if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {}
        var ctx = audioCtx;
        var now = ctx.currentTime;
        var master = ctx.createGain();
        master.gain.value = 0.0001;
        master.connect(ctx.destination);
        master.gain.linearRampToValueAtTime(0.12, now + 0.35);
        master.gain.linearRampToValueAtTime(0.09, now + 2.2);
        master.gain.linearRampToValueAtTime(0.0001, now + 4.0);
        var notes = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [220, 261.63, 329.63]];
        notes.forEach(function (chord, ci) {
          var t0 = now + ci * 0.95;
          chord.forEach(function (freq, ni) {
            var o = ctx.createOscillator();
            var g = ctx.createGain();
            o.type = ni === 0 ? "sine" : "triangle";
            o.frequency.value = freq;
            g.gain.value = 0.0001;
            o.connect(g); g.connect(master);
            g.gain.linearRampToValueAtTime(0.18 / (ni + 1), t0 + 0.15);
            g.gain.linearRampToValueAtTime(0.0001, t0 + 1.05);
            o.start(t0); o.stop(t0 + 1.1);
          });
        });
      } catch (e) { finish(); }
    });
  }
  function speakWonder() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 2800);
      try {
        if (!window.speechSynthesis) { finish(); return; }
        var u = new SpeechSynthesisUtterance("Wonder Navigation");
        u.rate = 0.92; u.pitch = 1.05;
        var v = pickFemaleVoice();
        if (v) u.voice = v;
        u.onend = finish;
        u.onerror = finish;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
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
    setTimeout(hideSplash, 5200);
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      try { if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {}
    } catch (e) {}
    try { await playIntroTheme(); } catch (e) {}
    try { await speakWonder(); } catch (e) {}
    hideSplash();
  }
  const TUTOR = [
    { t: "Welcome to Wonder Navigation", p: "Cinematic night HUD, live guidance, business search, and full customisation." },
    { t: "Search & businesses", p: "Type any place or tap a category. Results show as rich cards. Tap one for details, then Navigate." },
    { t: "Drive mode", p: "Glowing animated route, next-turn banner, journey progress, speed, compass and spoken guidance." },
    { t: "Make it yours", p: "Settings: map styles, route & accent colours, 3D pitch, units, device voices, sounds." }
  ];
  let step = 0;
  function renderTutor() {
    const d = TUTOR[step];
    var tutor = el("tutor"); if (!tutor) return;
    tutor.innerHTML = '<div class="dots">' + TUTOR.map(function (_, i) { return '<i class="' + (i === step ? 'on' : '') + '"></i>'; }).join('') + '</div><h1>' + d.t + '</h1><p>' + d.p + '</p><button class="btn btn-accent" id="tutorNext" style="width:100%">' + (step < TUTOR.length - 1 ? 'Next' : 'Start exploring') + '</button>';
    var next = el("tutorNext");
    if (next) next.onclick = function () {
      beep(660, 0.05); step++;
      if (step >= TUTOR.length) { var ov = el("overlay"); if (ov) ov.classList.remove("show"); cfg.tut = false; save(); }
      else renderTutor();
    };
  }
  if (cfg.tut) renderTutor(); else { const ov = el("overlay"); if (ov) ov.classList.remove("show"); }
  function fmtDist(m) {
    if (m == null) return "";
    if (cfg.units === "mi") { const mi = m / 1609.34; return mi < 0.1 ? Math.round(m * 3.281) + " ft" : mi.toFixed(mi < 10 ? 1 : 0) + " mi"; }
    return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
  }
  function fmtDur(s) {
    if (s == null) return "";
    const m = Math.round(s / 60);
    return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
  }
  function speak(text) {
    if (!cfg.voiceOn || !window.speechSynthesis || !text || text === lastSpoken) return;
    lastSpoken = text;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = cfg.voiceRate;
      const voices = speechSynthesis.getVoices();
      const v = voices.find(function (x) { return x.voiceURI === cfg.voiceURI; }) || pickFemaleVoice() || voices.find(function (x) { return /en-ZA|en-GB|en-US|en-AU|af/i.test(x.lang); }) || voices[0];
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  function fillVoices() {
    const sel = el("voiceSel"); if (!sel) return;
    if (!window.speechSynthesis) return;
    try {
      const voices = speechSynthesis.getVoices(); const keep = sel.value || cfg.voiceURI;
      sel.innerHTML = '<option value="">System default</option>';
      voices.forEach(function (v) {
        const o = document.createElement("option"); o.value = v.voiceURI; o.textContent = v.name + " (" + v.lang + ")";
        if (v.voiceURI === keep) o.selected = true; sel.appendChild(o);
      });
    } catch (e) {}
  }
  if (window.speechSynthesis) {
    try { speechSynthesis.onvoiceschanged = fillVoices; } catch (e) {}
    setTimeout(fillVoices, 400);
    setTimeout(fillVoices, 1500);
  }
  function setPuck(lng, lat, heading) {
    if (!map) return;
    if (!marker) {
      const n = document.createElement("div");
      n.style.cssText = "width:36px;height:36px;display:grid;place-items:center;filter:drop-shadow(0 2px 6px #000a)";
      n.innerHTML = '<div style="width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:18px solid #f4f1ea"></div>';
      marker = new maplibregl.Marker({ element: n, rotationAlignment: "map", pitchAlignment: "map" });
    }
    marker.setLngLat([lng, lat]).setRotation(heading || 0).addTo(map);
  }
  async function reverse(lng, lat) {
    try {
      const r = await fetch(NOM + "/reverse?format=jsonv2&lat=" + lat + "&lon=" + lng + "&zoom=17", { headers: { Accept: "application/json" } });
      if (!r.ok) return null; const j = await r.json(); return j.name || j.display_name || null;
    } catch (e) { return null; }
  }
  async function weather(lat, lng) {
    try {
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lng + "&current=temperature_2m,weather_code&timezone=auto");
      if (!r.ok) return; const j = await r.json();
      const t = j.current && j.current.temperature_2m; const c = j.current && j.current.weather_code;
      const L = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 61: "Rain", 80: "Showers", 95: "Thunder" };
      var w = el("weather"); if (w) w.textContent = t != null ? Math.round(t) + "° · " + (L[c] || "Weather") : "";
    } catch (e) {}
  }
  function onFix(lng, lat, acc, heading, speed) {
    fix = { lng: lng, lat: lat, acc: acc, heading: heading, speed: speed, at: Date.now() };
    setPuck(lng, lat, heading);
    const sp = speed != null && speed > 0 ? Math.round(speed * (cfg.units === "mi" ? 2.23694 : 3.6)) : 0;
    var se = el("speed"); if (se) se.textContent = String(sp);
    var su = el("speedUnit"); if (su) su.textContent = cfg.units === "mi" ? "mph" : "km/h";
    const h = heading != null ? heading : map ? map.getBearing() : 0;
    const needle = el("needle"); if (needle) needle.style.transform = "translateX(-50%) rotate(" + h + "deg)";
    if (follow && map) {
      map.easeTo({ center: [lng, lat], bearing: heading || map.getBearing(), pitch: use3d ? cfg.pitch : 0, zoom: Math.max(map.getZoom(), 16.2), duration: 600, essential: true });
    }
    if (session) updateGuide(lng, lat);
  }
  function amenityLabel(item) {
    const t = (item.type || item.class || "").toLowerCase(); const tags = item.extratags || {};
    if (tags.amenity) return tags.amenity; if (tags.shop) return "shop · " + tags.shop;
    if (tags.tourism) return tags.tourism; if (tags.cuisine) return "restaurant"; return t || "place";
  }
  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  async function search(q) {
    if (!q || !q.trim()) return;
    status("Searching…"); el("hits").classList.add("show"); el("hits").innerHTML = "";
    el("routes").classList.remove("show"); el("detail").classList.remove("show");
    try {
      const url = NOM + "/search?format=jsonv2&q=" + encodeURIComponent(q) + "&limit=12&addressdetails=1&extratags=1&namedetails=1";
      const r = await fetch(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("search failed");
      const list = await r.json();
      if (!list.length) { el("hits").innerHTML = '<div class="row"><small>No results.</small></div>'; status(""); return; }
      recents.unshift({ q: q.trim(), at: Date.now() }); saveRecents();
      el("hits").innerHTML = list.map(function (item, i) {
        const name = (item.namedetails && item.namedetails.name) || item.display_name.split(",")[0];
        const kind = amenityLabel(item);
        return '<button type="button" class="row" data-i="' + i + '"><div class="title">' + escapeHtml(name) + '</div><small>' + escapeHtml(item.display_name) + '</small><span class="tag">' + escapeHtml(kind) + '</span></button>';
      }).join("");
      el("hits").querySelectorAll(".row").forEach(function (btn) {
        btn.onclick = function () { openDetail(list[+btn.dataset.i]); beep(520, 0.05); };
      });
      status(list.length + " places");
    } catch (e) {
      status("Search unavailable — check connection");
      el("hits").innerHTML = '<div class="row"><small>Network error.</small></div>';
    }
  }
  function openDetail(item) {
    if (!map) return;
    currentDetail = item;
    const name = (item.namedetails && item.namedetails.name) || item.display_name.split(",")[0];
    el("detailType").textContent = amenityLabel(item);
    el("detailName").textContent = name;
    el("detailAddr").textContent = item.display_name;
    el("detailMeta").innerHTML = "<span>OpenStreetMap place</span>";
    el("detail").classList.add("show"); el("hits").classList.remove("show");
    const lng = +item.lon, lat = +item.lat;
    map.flyTo({ center: [lng, lat], zoom: 16, pitch: use3d ? cfg.pitch : 0, duration: 1200 });
    if (window._tmpMarker) window._tmpMarker.remove();
    window._tmpMarker = new maplibregl.Marker({ color: cfg.accentColor }).setLngLat([lng, lat]).addTo(map);
  }
  bind("btnCloseDetail", "onclick", function () {
    el("detail").classList.remove("show");
    if (window._tmpMarker) { window._tmpMarker.remove(); window._tmpMarker = null; }
  });
  bind("btnGoHere", "onclick", function () {
    if (!currentDetail || !fix) { status("Waiting for your location…"); return; }
    routeTo({ lng: +currentDetail.lon, lat: +currentDetail.lat, name: currentDetail.display_name });
    el("detail").classList.remove("show"); beep(700, 0.08);
  });
  bind("btnFav", "onclick", function () {
    if (!currentDetail) return;
    favs.unshift({ name: ((currentDetail.namedetails && currentDetail.namedetails.name) || currentDetail.display_name.split(",")[0]), lat: +currentDetail.lat, lng: +currentDetail.lon, at: Date.now() });
    saveFavs(); status("Saved to favourites"); beep(880, 0.07);
  });
  async function routeTo(dest) {
    if (!fix) { status("Need GPS fix first"); return; }
    if (!map) return;
    status("Calculating route…");
    try {
      const url = OSRM + "/route/v1/driving/" + fix.lng + "," + fix.lat + ";" + dest.lng + "," + dest.lat + "?overview=full&geometries=geojson&steps=true";
      const r = await fetch(url);
      if (!r.ok) throw new Error("route failed");
      const j = await r.json();
      if (!j.routes || !j.routes[0]) throw new Error("no route");
      const route = j.routes[0];
      session = { dest: dest, route: route, coords: route.geometry.coordinates, steps: route.legs[0].steps, distance: route.distance, duration: route.duration, startedAt: Date.now() };
      drawRoute(session.coords);
      el("routebar").classList.add("show"); el("journey").classList.add("show"); el("maneuver").classList.add("show");
      el("eta").textContent = fmtDur(route.duration);
      el("routeSum").textContent = fmtDist(route.distance) + " · " + (dest.name || "Destination").split(",")[0];
      el("jLeft").textContent = fmtDist(route.distance) + " left"; el("jEta").textContent = "ETA " + fmtDur(route.duration);
      el("jFill").style.width = "0%"; el("jDot").style.left = "0%"; status("");
      speak("Route ready. " + fmtDur(route.duration) + ", " + fmtDist(route.distance) + ".");
      follow = true; el("btnFollow").classList.add("on");
      const b = new maplibregl.LngLatBounds();
      session.coords.forEach(function (c) { b.extend(c); });
      map.fitBounds(b, { padding: 80, pitch: use3d ? 45 : 0, duration: 1400 });
    } catch (e) { status("Routing failed — try again."); }
  }
  function drawRoute(coords) {
    if (!map) return;
    const src = map.getSource("route");
    const geo = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
    if (src) { src.setData(geo); }
    else {
      map.addSource("route", { type: "geojson", data: geo, lineMetrics: true });
      map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": cfg.routeColor, "line-width": 14, "line-opacity": 0.25, "line-blur": 4 } });
      map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": cfg.routeColor, "line-width": 6, "line-opacity": 0.95 } });
      map.addLayer({ id: "route-dash", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 2.5, "line-opacity": 0.55, "line-dasharray": [0, 4, 1.5] } });
    }
    if (map.getLayer("route-glow")) {
      map.setPaintProperty("route-glow", "line-color", cfg.routeColor);
      map.setPaintProperty("route-line", "line-color", cfg.routeColor);
    }
    if (animId) cancelAnimationFrame(animId);
    let t = 0;
    function tick() {
      t += 0.35;
      if (map.getLayer("route-dash")) map.setPaintProperty("route-dash", "line-dasharray", [t % 8, 4, 1.5]);
      animId = requestAnimationFrame(tick);
    }
    tick();
  }
  function clearRoute() {
    session = null;
    if (map) {
      ["route-glow", "route-line", "route-dash"].forEach(function (id) { if (map.getLayer(id)) map.removeLayer(id); });
      if (map.getSource("route")) map.removeSource("route");
    }
    if (animId) cancelAnimationFrame(animId);
    el("routebar").classList.remove("show"); el("journey").classList.remove("show"); el("maneuver").classList.remove("show");
    lastSpoken = "";
  }
  function nearestStep(lng, lat) {
    if (!session) return null;
    let best = 0, bestD = Infinity;
    session.steps.forEach(function (s, i) {
      const c = s.maneuver.location;
      const d = Math.hypot(c[0] - lng, c[1] - lat);
      if (d < bestD) { bestD = d; best = i; }
    });
    return session.steps[best];
  }
  function updateGuide(lng, lat) {
    if (!session) return;
    const coords = session.coords; let closest = 0, minD = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = Math.hypot(coords[i][0] - lng, coords[i][1] - lat);
      if (d < minD) { minD = d; closest = i; }
    }
    const pct = Math.min(99, Math.round((closest / Math.max(1, coords.length - 1)) * 100));
    el("jFill").style.width = pct + "%"; el("jDot").style.left = pct + "%";
    const remainRatio = 1 - closest / Math.max(1, coords.length - 1);
    const remainDist = session.distance * remainRatio; const remainDur = session.duration * remainRatio;
    el("jLeft").textContent = fmtDist(remainDist) + " left"; el("jEta").textContent = "ETA " + fmtDur(remainDur);
    el("eta").textContent = fmtDur(remainDur);
    el("routeSum").textContent = fmtDist(remainDist) + " · " + (session.dest.name || "Destination").split(",")[0];
    const step = nearestStep(lng, lat); if (!step) return;
    const dist = Math.hypot(step.maneuver.location[0] - lng, step.maneuver.location[1] - lat) * 111320;
    const type = (step.maneuver.type || "") + " " + (step.maneuver.modifier || "");
    el("maneuverIcon").textContent = turnIcon(type);
    el("maneuverDist").textContent = fmtDist(Math.max(0, dist));
    const road = step.name || step.ref || "the road";
    const instruction = step.maneuver.instruction || humanTurn(type) + " onto " + road;
    el("maneuverText").textContent = instruction;
    if (dist < 80 && dist > 15) speak(instruction);
    if (remainDist < 40) { speak("You have arrived."); status("Arrived"); setTimeout(clearRoute, 2500); }
  }
  function turnIcon(t) {
    t = (t || "").toLowerCase();
    if (t.indexOf("left") >= 0) return "←"; if (t.indexOf("right") >= 0) return "→";
    if (t.indexOf("uturn") >= 0 || t.indexOf("u-turn") >= 0) return "↩";
    if (t.indexOf("roundabout") >= 0) return "↻"; if (t.indexOf("arrive") >= 0) return "◉"; return "↑";
  }
  function humanTurn(t) {
    t = (t || "").toLowerCase();
    if (t.indexOf("left") >= 0) return "Turn left"; if (t.indexOf("right") >= 0) return "Turn right";
    if (t.indexOf("uturn") >= 0) return "Make a U-turn"; if (t.indexOf("straight") >= 0) return "Continue straight";
    if (t.indexOf("roundabout") >= 0) return "Enter the roundabout"; return "Continue";
  }
  function hideMapLoading() {
    const ml = el("map-loading"); if (ml) ml.classList.add("hide");
  }
  function forceResize() {
    if (!map) return;
    try { map.resize(); } catch (e) {}
  }
  function initMap() {
    if (typeof maplibregl === "undefined") {
      status("Map engine failed to load");
      hideMapLoading();
      try { if (window.__wnKillSplash) window.__wnKillSplash(); } catch (e) {}
      return;
    }
    const style = STYLES[cfg.mapStyle] || STYLES.dark;
    map = new maplibregl.Map({
      container: "map",
      style: style,
      center: [28.0473, -26.2041],
      zoom: 12.5,
      pitch: cfg.pitch,
      bearing: 0,
      attributionControl: true,
      maxPitch: 75,
      failIfMajorPerformanceCaveat: false
    });
    try { map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right"); } catch (e) {}
    let styleAttempts = 0;
    function tryFallback() {
      styleAttempts++;
      if (styleAttempts >= FALLBACK_STYLES.length) {
        status("Map tiles unavailable — check internet");
        hideMapLoading();
        return;
      }
      status("Switching map style…");
      try { map.setStyle(FALLBACK_STYLES[styleAttempts]); } catch (e) { tryFallback(); }
    }
    map.on("load", function () {
      forceResize(); hideMapLoading(); status("");
      try {
        map.setFog({ color: "rgb(8,10,14)", "high-color": "rgb(24,28,36)", "horizon-blend": 0.06, "space-color": "rgb(5,7,10)", "star-intensity": 0.12 });
      } catch (e) {}
      setTimeout(forceResize, 100);
      setTimeout(forceResize, 400);
      setTimeout(forceResize, 1000);
    });
    map.on("style.load", function () { forceResize(); hideMapLoading(); });
    map.on("error", function () {
      if (styleAttempts < FALLBACK_STYLES.length) {
        status("Map load issue — trying backup…");
        tryFallback();
      }
    });
    setTimeout(function () {
      const ml = el("map-loading");
      if (ml && !ml.classList.contains("hide")) tryFallback();
    }, 6000);
    if (window.ResizeObserver) new ResizeObserver(forceResize).observe(document.body);
    window.addEventListener("orientationchange", function () { setTimeout(forceResize, 300); });
    window.addEventListener("resize", forceResize);
  }
  function startGps() {
    if (!navigator.geolocation) { status("Geolocation not available"); return; }
    navigator.geolocation.watchPosition(
      function (p) {
        const c = p.coords;
        onFix(c.longitude, c.latitude, c.accuracy, c.heading, c.speed);
        if (!window._revDone || Date.now() - window._revDone > 45000) {
          window._revDone = Date.now();
          reverse(c.longitude, c.latitude).then(function (n) { if (n) { var pl = el("place"); if (pl) pl.textContent = n.split(",")[0]; } });
          weather(c.latitude, c.longitude);
        }
      },
      function (err) { status("Location: " + (err.message || "denied")); },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 12000 }
    );
  }
  bind("form", "onsubmit", function (e) {
    e.preventDefault();
    const q = el("q").value.trim();
    if (q) search(q);
  });
  bind("q", "oninput", function () { el("btnClear").hidden = !el("q").value; });
  bind("btnClear", "onclick", function () {
    el("q").value = ""; el("btnClear").hidden = true;
    el("hits").classList.remove("show"); el("hits").innerHTML = "";
  });
  bind("cats", "onclick", function (e) {
    const b = e.target.closest("button[data-q]");
    if (!b) return;
    el("cats").querySelectorAll("button").forEach(function (x) { x.classList.remove("active"); });
    b.classList.add("active");
    let query = b.dataset.q;
    if (fix) query = query + " near " + fix.lat.toFixed(3) + "," + fix.lng.toFixed(3);
    el("q").value = b.textContent.replace(/^[^\w]+/, "").trim();
    search(query); beep(480, 0.04);
  });
  bind("btnLocate", "onclick", function () {
    if (fix && map) { map.flyTo({ center: [fix.lng, fix.lat], zoom: 17, pitch: use3d ? cfg.pitch : 0, duration: 900 }); beep(520, 0.05); }
    else status("Waiting for GPS…");
  });
  bind("btnNorth", "onclick", function () { if (map) map.easeTo({ bearing: 0, duration: 600 }); beep(400, 0.04); });
  bind("btnFollow", "onclick", function () { follow = !follow; el("btnFollow").classList.toggle("on", follow); beep(500, 0.04); });
  bind("btn3d", "onclick", function () {
    use3d = !use3d; el("btn3d").classList.toggle("on", use3d);
    if (map) map.easeTo({ pitch: use3d ? cfg.pitch : 0, duration: 700 }); beep(550, 0.04);
  });
  bind("btnVoice", "onclick", function () {
    cfg.voiceOn = !cfg.voiceOn; save();
    el("btnVoice").textContent = cfg.voiceOn ? "🔊" : "🔇";
    if (cfg.voiceOn) speak("Voice guidance on"); else { try { speechSynthesis.cancel(); } catch (e) {} }
    beep(600, 0.05);
  });
  bind("btnEnd", "onclick", function () { clearRoute(); status("Route ended"); beep(320, 0.08, "triangle"); });
  bind("btnOverview", "onclick", function () {
    if (!session || !map) return;
    const b = new maplibregl.LngLatBounds();
    session.coords.forEach(function (c) { b.extend(c); });
    map.fitBounds(b, { padding: 70, pitch: 40, duration: 1200 });
    follow = false; el("btnFollow").classList.remove("on");
  });
  bind("btnSettings", "onclick", function () {
    el("settings").classList.add("show");
    el("mapStyle").value = cfg.mapStyle; el("routeColor").value = cfg.routeColor;
    el("accentColor").value = cfg.accentColor; el("units").value = cfg.units;
    el("pitch").value = cfg.pitch; el("pitchVal").textContent = cfg.pitch + "°";
    el("voiceRate").value = cfg.voiceRate; el("voiceOn").checked = cfg.voiceOn;
    el("soundsOn").checked = cfg.soundsOn; el("autoNight").checked = cfg.autoNight;
    el("tutorialAgain").checked = false; fillVoices(); beep(440, 0.04);
  });
  bind("btnCloseSettings", "onclick", function () {
    cfg.mapStyle = el("mapStyle").value; cfg.routeColor = el("routeColor").value;
    cfg.accentColor = el("accentColor").value; cfg.units = el("units").value;
    cfg.pitch = +el("pitch").value; cfg.voiceRate = +el("voiceRate").value;
    cfg.voiceURI = el("voiceSel").value; cfg.voiceOn = el("voiceOn").checked;
    cfg.soundsOn = el("soundsOn").checked; cfg.autoNight = el("autoNight").checked;
    if (el("tutorialAgain").checked) cfg.tut = true;
    save(); applyAccent();
    const newStyle = STYLES[cfg.mapStyle];
    if (newStyle && map) {
      const center = map.getCenter(), zoom = map.getZoom(), bearing = map.getBearing();
      map.setStyle(newStyle);
      map.once("style.load", function () {
        map.setCenter(center); map.setZoom(zoom); map.setBearing(bearing);
        map.setPitch(use3d ? cfg.pitch : 0);
        if (session) drawRoute(session.coords);
      });
    }
    el("settings").classList.remove("show"); beep(500, 0.05);
  });
  bind("pitch", "oninput", function () { el("pitchVal").textContent = el("pitch").value + "°"; });
  bind("btnClearFavs", "onclick", function () { favs.length = 0; recents.length = 0; saveFavs(); saveRecents(); status("Cleared"); });
  document.body.addEventListener("touchstart", function once() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
    document.body.removeEventListener("touchstart", once);
  }, { passive: true });
  setTimeout(function () { try { runStartupSequence(); } catch (e) { try { hideSplash(); } catch (x) {} } }, 200);
  try { initMap(); } catch (e) { status("Map error"); hideMapLoading(); try { hideSplash(); } catch (x) {} }
  try { startGps(); } catch (e) {}
  var bv = el("btnVoice"); if (bv) bv.textContent = cfg.voiceOn ? "🔊" : "🔇";
  let first = true;
  const _onFix = onFix;
  onFix = function (lng, lat, acc, heading, speed) {
    _onFix(lng, lat, acc, heading, speed);
    if (first && map) {
      first = false;
      map.flyTo({ center: [lng, lat], zoom: 15.5, pitch: cfg.pitch, duration: 1800 });
    }
  };
})();
