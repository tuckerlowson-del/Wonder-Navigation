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
  const FALLBACK = [STYLES.dark, STYLES.liberty, STYLES.demo];
  const S = JSON.parse(localStorage.getItem("wn_settings") || "{}");
  const favs = JSON.parse(localStorage.getItem("wn_favs") || "[]");
  const recents = JSON.parse(localStorage.getItem("wn_recents") || "[]");
  const cfg = {
    mapStyle: S.mapStyle || "dark", routeColor: S.routeColor || "#f0c35c",
    accentColor: S.accentColor || "#e8b84a", units: S.units || "km",
    voiceOn: S.voiceOn !== false, soundsOn: S.soundsOn !== false,
    voiceRate: S.voiceRate || 1, voiceURI: S.voiceURI || "",
    pitch: S.pitch != null ? S.pitch : 62, autoNight: S.autoNight !== false, tut: S.tut !== false
  };
  const save = () => localStorage.setItem("wn_settings", JSON.stringify(cfg));
  const saveFavs = () => localStorage.setItem("wn_favs", JSON.stringify(favs));
  const saveRecents = () => localStorage.setItem("wn_recents", JSON.stringify(recents.slice(0, 20)));
  const el = (id) => document.getElementById(id);
  function bind(id, event, fn) { var n = el(id); if (n) n[event] = fn; }
  const status = (m) => { const s = el("status"); if (s) s.textContent = m || ""; };
  let map, marker, follow = true, use3d = true, fix = null, session = null, lastSpoken = "", animId = 0, currentDetail = null, audioCtx = null;
  let userCountry = "za";
  let routeAlts = [];
  function applyAccent() {
    document.documentElement.style.setProperty("--accent", cfg.accentColor);
    document.documentElement.style.setProperty("--route", cfg.routeColor);
  }
  applyAccent();
  function sfx(kind) {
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
      else if (kind === "error") { tone(220, 0, 0.12, "square", 0.1); tone(180, 0.12, 0.15, "square", 0.08); }
      else if (kind === "ok") { tone(660, 0, 0.06); tone(880, 0.07, 0.08); }
      else if (kind === "settings") tone(480, 0, 0.05, "triangle", 0.07);
      else tone(500, 0, 0.05);
    } catch (e) {}
  }
  function beep(freq, dur, type, gain) {
    if (!cfg.soundsOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "sine"; o.frequency.value = freq || 440; g.gain.value = gain || 0.04;
      o.connect(g); g.connect(audioCtx.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.06));
      o.stop(audioCtx.currentTime + (dur || 0.06));
    } catch (e) {}
  }
  function unlockAudioAndVoice() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
    try {
      if (window.speechSynthesis) {
        var u = new SpeechSynthesisUtterance(" ");
        u.volume = 0; speechSynthesis.speak(u); speechSynthesis.cancel();
      }
    } catch (e) {}
  }
  ["touchstart", "click", "pointerdown"].forEach(function (ev) {
    document.body.addEventListener(ev, function () { unlockAudioAndVoice(); }, { passive: true, once: true });
  });
  setInterval(function () { lastSpoken = ""; }, 10000);
  function pickFemaleVoice() {
    try {
      if (!window.speechSynthesis) return null;
      var voices = speechSynthesis.getVoices() || [];
      var prefer = [/female/i, /woman/i, /zira/i, /samantha/i, /karen/i, /moira/i, /tessa/i, /fiona/i, /victoria/i];
      for (var i = 0; i < prefer.length; i++) {
        var v = voices.find(function (x) { return prefer[i].test(x.name); });
        if (v) return v;
      }
      var en = voices.filter(function (v) { return /en/i.test(v.lang); });
      return en[0] || voices[0] || null;
    } catch (e) { return null; }
  }
  function playFordDoorChime() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 1400);
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        try { if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {}
        var ctx = audioCtx, now = ctx.currentTime;
        [{ f: 523.25, t: 0, d: 0.16 }, { f: 659.25, t: 0.14, d: 0.2 }, { f: 783.99, t: 0.34, d: 0.26 }, { f: 1046.5, t: 0.58, d: 0.32 }].forEach(function (tn) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = tn.f; g.gain.value = 0.0001;
          o.connect(g); g.connect(ctx.destination);
          var t0 = now + tn.t;
          g.gain.linearRampToValueAtTime(0.24, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + tn.d);
          o.start(t0); o.stop(t0 + tn.d + 0.04);
        });
      } catch (e) { finish(); }
    });
  }
  function speakWonder() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      setTimeout(finish, 2500);
      try {
        if (!window.speechSynthesis) { finish(); return; }
        var u = new SpeechSynthesisUtterance("Wonder Navigation");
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
    setTimeout(hideSplash, 4200);
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      try { if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {}
    } catch (e) {}
    try { await playFordDoorChime(); } catch (e) {}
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
  if (cfg.tut) renderTutor(); else { var ov = el("overlay"); if (ov) ov.classList.remove("show"); }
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
  function speak(text) {
    if (!cfg.voiceOn || !window.speechSynthesis || !text || text === lastSpoken) return;
    lastSpoken = text;
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.rate = cfg.voiceRate;
      var voices = speechSynthesis.getVoices();
      var v = voices.find(function (x) { return x.voiceURI === cfg.voiceURI; }) || pickFemaleVoice() || voices[0];
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  function fillVoices() {
    var sel = el("voiceSel"); if (!sel || !window.speechSynthesis) return;
    try {
      var voices = speechSynthesis.getVoices(), keep = sel.value || cfg.voiceURI;
      sel.innerHTML = '<option value="">System default</option>';
      voices.forEach(function (v) {
        var o = document.createElement("option");
        o.value = v.voiceURI; o.textContent = v.name + " (" + v.lang + ")";
        if (v.voiceURI === keep) o.selected = true;
        sel.appendChild(o);
      });
    } catch (e) {}
  }
  if (window.speechSynthesis) {
    try { speechSynthesis.onvoiceschanged = fillVoices; } catch (e) {}
    setTimeout(fillVoices, 400); setTimeout(fillVoices, 1500);
  }
  function setPuck(lng, lat, heading) {
    if (!map) return;
    if (!marker) {
      var n = document.createElement("div");
      n.style.cssText = "width:36px;height:36px;display:grid;place-items:center;filter:drop-shadow(0 2px 6px #000a)";
      n.innerHTML = '<div style="width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:18px solid #f4f1ea"></div>';
      marker = new maplibregl.Marker({ element: n, rotationAlignment: "map", pitchAlignment: "map" });
    }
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
  function onFix(lng, lat, acc, heading, speed) {
    fix = { lng: lng, lat: lat, acc: acc, heading: heading, speed: speed, at: Date.now() };
    setPuck(lng, lat, heading);
    var sp = speed != null && speed > 0 ? Math.round(speed * (cfg.units === "mi" ? 2.23694 : 3.6)) : 0;
    var se = el("speed"); if (se) se.textContent = String(sp);
    var su = el("speedUnit"); if (su) su.textContent = cfg.units === "mi" ? "mph" : "km/h";
    var h = heading != null ? heading : map ? map.getBearing() : 0;
    var needle = el("needle"); if (needle) needle.style.transform = "translateX(-50%) rotate(" + h + "deg)";
    var nowt = Date.now();
    if (follow && map && (nowt - (window._lastCamAt || 0) > 800)) {
      window._lastCamAt = nowt;
      map.easeTo({ center: [lng, lat], bearing: heading != null ? heading : map.getBearing(), pitch: use3d ? cfg.pitch : 0, zoom: Math.max(map.getZoom(), 15.8), duration: 450, essential: true });
    }
    if (session && (nowt - (window._lastGuideAt || 0) > 1000)) {
      window._lastGuideAt = nowt;
      updateGuide(lng, lat);
    }
  }
  function amenityLabel(item) {
    var t = (item.type || item.class || "").toLowerCase(), tags = item.extratags || {};
    if (tags.amenity) return tags.amenity;
    if (tags.shop) return "shop · " + tags.shop;
    if (tags.tourism) return tags.tourism;
    return t || "place";
  }
  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  async function search(q) {
    if (!q || !q.trim()) return;
    status("Searching…"); el("hits").classList.add("show"); el("hits").innerHTML = "";
    el("routes").classList.remove("show"); el("detail").classList.remove("show");
    sfx("search");
    try {
      var raw = q.trim();
      var cc = userCountry || "za";
      var viewbox = "";
      if (fix) {
        var d = 0.85;
        viewbox = "&viewbox=" + (fix.lng - d) + "," + (fix.lat + d) + "," + (fix.lng + d) + "," + (fix.lat - d) + "&bounded=0";
      }
      var url = NOM + "/search?format=jsonv2&q=" + encodeURIComponent(raw) +
        "&limit=12&addressdetails=1&extratags=1&namedetails=1&countrycodes=" + encodeURIComponent(cc) + viewbox;
      var r = await fetch(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("search failed");
      var list = await r.json();
      if (!list.length) {
        url = NOM + "/search?format=jsonv2&q=" + encodeURIComponent(raw) +
          "&limit=12&addressdetails=1&extratags=1&namedetails=1" + viewbox;
        r = await fetch(url, { headers: { Accept: "application/json" } });
        if (r.ok) list = await r.json();
      }
      if (!list.length) { el("hits").innerHTML = '<div class="row"><small>No results in your area. Try a clearer name.</small></div>'; status(""); sfx("error"); return; }
      list.sort(function (a, b) {
        var ac = ((a.address && a.address.country_code) || "").toLowerCase() === cc ? 0 : 1;
        var bc = ((b.address && b.address.country_code) || "").toLowerCase() === cc ? 0 : 1;
        if (ac !== bc) return ac - bc;
        if (fix) return Math.hypot((+a.lon)-fix.lng,(+a.lat)-fix.lat) - Math.hypot((+b.lon)-fix.lng,(+b.lat)-fix.lat);
        return 0;
      });
      recents.unshift({ q: raw, at: Date.now() }); saveRecents();
      el("hits").innerHTML = list.map(function (item, i) {
        var name = (item.namedetails && item.namedetails.name) || item.display_name.split(",")[0];
        var country = (item.address && item.address.country) || "";
        return '<button type="button" class="row" data-i="' + i + '"><div class="title">' + escapeHtml(name) + '</div><small>' + escapeHtml(item.display_name) + '</small><span class="tag">' + escapeHtml(amenityLabel(item)) + (country ? " · " + escapeHtml(country) : "") + "</span></button>";
      }).join("");
      el("hits").querySelectorAll(".row").forEach(function (btn) {
        btn.onclick = function () { openDetail(list[+btn.dataset.i]); sfx("tap"); };
      });
      status(list.length + " places · " + cc.toUpperCase());
      sfx("ok");
    } catch (e) {
      status("Search unavailable — check connection");
      el("hits").innerHTML = '<div class="row"><small>Network error.</small></div>';
      sfx("error");
    }
  }
  function openDetail(item) {
    if (!map) return;
    currentDetail = item;
    var name = (item.namedetails && item.namedetails.name) || item.display_name.split(",")[0];
    el("detailType").textContent = amenityLabel(item);
    el("detailName").textContent = name;
    el("detailAddr").textContent = item.display_name;
    el("detailMeta").innerHTML = "<span>OpenStreetMap place</span>";
    el("detail").classList.add("show"); el("hits").classList.remove("show");
    var lng = +item.lon, lat = +item.lat;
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
    el("detail").classList.remove("show"); sfx("navstart");
  });
  bind("btnFav", "onclick", function () {
    if (!currentDetail) return;
    favs.unshift({ name: ((currentDetail.namedetails && currentDetail.namedetails.name) || currentDetail.display_name.split(",")[0]), lat: +currentDetail.lat, lng: +currentDetail.lon, at: Date.now() });
    saveFavs(); status("Saved to favourites"); sfx("ok");
  });
  async function routeTo(dest) {
    if (!fix) { status("Need GPS fix first"); sfx("error"); return; }
    if (!map) return;
    status("Finding best routes…");
    try {
      status("Finding best routes…");
      sfx("navstart");
      var url = OSRM + "/route/v1/driving/" + fix.lng + "," + fix.lat + ";" + dest.lng + "," + dest.lat +
        "?overview=full&geometries=geojson&steps=true&alternatives=true";
      var r = await fetch(url);
      if (!r.ok) throw new Error("route failed");
      var j = await r.json();
      if (!j.routes || !j.routes[0]) throw new Error("no route");
      var alts = j.routes.slice().sort(function(a,b){ return a.duration - b.duration; });
      var route = alts[0];
      session = { dest: dest, route: route, coords: route.geometry.coordinates, steps: route.legs[0].steps, distance: route.distance, duration: route.duration, startedAt: Date.now(), altIndex: 0, alts: alts };
      drawRoute(session.coords);
      el("routebar").classList.add("show"); el("journey").classList.add("show"); el("maneuver").classList.add("show");
      el("eta").textContent = fmtDur(route.duration);
      var hint = alts.length > 1 ? (" · " + alts.length + " routes · fastest") : "";
      el("routeSum").textContent = fmtDist(route.distance) + " · " + (dest.name || "Destination").split(",")[0] + hint;
      el("jLeft").textContent = fmtDist(route.distance) + " left"; el("jEta").textContent = "ETA " + fmtDur(route.duration);
      el("jFill").style.width = "0%"; el("jDot").style.left = "0%"; status("");
      try { showRouteAlts(); } catch (e) {}
      speak("Navigation started. " + fmtDur(route.duration) + ", " + fmtDist(route.distance) + ".");
      follow = true; el("btnFollow").classList.add("on");
      var b = new maplibregl.LngLatBounds();
      session.coords.forEach(function (c) { b.extend(c); });
      map.fitBounds(b, { padding: 80, pitch: use3d ? 45 : 0, duration: 1400 });
    } catch (e) { status("Routing failed — try again."); sfx("error"); }
  }
  function showRouteAlts() {
    var box = el("routes");
    if (!box || !session || !session.alts || session.alts.length < 2) { if (box) box.classList.remove("show"); return; }
    box.classList.add("show");
    box.innerHTML = session.alts.map(function (rt, i) {
      var label = i === 0 ? "Fastest" : ("Alt " + i);
      var slow = i === 0 ? "" : (" +" + Math.max(1, Math.round((rt.duration - session.alts[0].duration) / 60)) + " min");
      return '<button type="button" class="row" data-alt="' + i + '"><div class="title">' + label + slow + '</div><small>' + fmtDist(rt.distance) + " · " + fmtDur(rt.duration) + '</small></button>';
    }).join("");
    box.querySelectorAll("[data-alt]").forEach(function (btn) {
      btn.onclick = function () {
        var i = +btn.dataset.alt;
        var route = session.alts[i];
        session.altIndex = i; session.route = route; session.coords = route.geometry.coordinates;
        session.steps = route.legs[0].steps; session.distance = route.distance; session.duration = route.duration;
        drawRoute(session.coords);
        el("eta").textContent = fmtDur(route.duration);
        el("routeSum").textContent = fmtDist(route.distance) + " · " + (session.dest.name || "Destination").split(",")[0];
        el("jLeft").textContent = fmtDist(route.distance) + " left";
        el("jEta").textContent = "ETA " + fmtDur(route.duration);
        showRouteAlts(); sfx("ok");
        speak("Switched route. " + fmtDur(route.duration) + ".");
      };
    });
  }
  function drawRoute(coords) {
    if (!map) return;
    var src = map.getSource("route");
    var geo = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
    if (src) src.setData(geo);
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
    if (animId) { try { cancelAnimationFrame(animId); } catch (e) {} try { clearTimeout(animId); } catch (e) {} }
    var t = 0;
    function tick() {
      t += 0.6;
      if (map && map.getLayer("route-dash")) try { map.setPaintProperty("route-dash", "line-dasharray", [t % 10, 5, 2]); } catch (e) {}
      animId = setTimeout(function () { animId = requestAnimationFrame(tick); }, 90);
    }
    tick();
  }
  function clearRoute() {
    session = null;
    if (map) {
      ["route-glow", "route-line", "route-dash"].forEach(function (id) { if (map.getLayer(id)) map.removeLayer(id); });
      if (map.getSource("route")) map.removeSource("route");
    }
    if (animId) { try { cancelAnimationFrame(animId); } catch (e) {} try { clearTimeout(animId); } catch (e) {} }
    el("routebar").classList.remove("show"); el("journey").classList.remove("show"); el("maneuver").classList.remove("show");
    var box = el("routes"); if (box) box.classList.remove("show");
    lastSpoken = "";
  }
  function nearestStep(lng, lat) {
    if (!session) return null;
    var best = 0, bestD = Infinity;
    session.steps.forEach(function (s, i) {
      var c = s.maneuver.location, d = Math.hypot(c[0] - lng, c[1] - lat);
      if (d < bestD) { bestD = d; best = i; }
    });
    return session.steps[best];
  }
  function updateGuide(lng, lat) {
    if (!session) return;
    var coords = session.coords, closest = 0, minD = Infinity;
    for (var i = 0; i < coords.length; i++) {
      var d = Math.hypot(coords[i][0] - lng, coords[i][1] - lat);
      if (d < minD) { minD = d; closest = i; }
    }
    var pct = Math.min(99, Math.round((closest / Math.max(1, coords.length - 1)) * 100));
    el("jFill").style.width = pct + "%"; el("jDot").style.left = pct + "%";
    var remainRatio = 1 - closest / Math.max(1, coords.length - 1);
    var remainDist = session.distance * remainRatio, remainDur = session.duration * remainRatio;
    el("jLeft").textContent = fmtDist(remainDist) + " left"; el("jEta").textContent = "ETA " + fmtDur(remainDur);
    el("eta").textContent = fmtDur(remainDur);
    el("routeSum").textContent = fmtDist(remainDist) + " · " + (session.dest.name || "Destination").split(",")[0];
    var step = nearestStep(lng, lat); if (!step) return;
    var dist = Math.hypot(step.maneuver.location[0] - lng, step.maneuver.location[1] - lat) * 111320;
    var type = (step.maneuver.type || "") + " " + (step.maneuver.modifier || "");
    el("maneuverIcon").textContent = /left/i.test(type) ? "←" : /right/i.test(type) ? "→" : /uturn/i.test(type) ? "↩" : "↑";
    el("maneuverDist").textContent = fmtDist(Math.max(0, dist));
    var road = step.name || step.ref || "the road";
    var instruction = step.maneuver.instruction || (/left/i.test(type) ? "Turn left" : /right/i.test(type) ? "Turn right" : "Continue") + " onto " + road;
    el("maneuverText").textContent = instruction;
    if (dist < 80 && dist > 15) { speak(instruction); sfx("turn"); }
    if (remainDist < 40) { speak("You have arrived."); status("Arrived"); sfx("arrive"); setTimeout(clearRoute, 2500); }
  }
  function hideMapLoading() { var ml = el("map-loading"); if (ml) ml.classList.add("hide"); }
  function forceResize() { if (map) try { map.resize(); } catch (e) {} }
  function applyGtaLook() {
    if (!map) return;
    try {
      try {
        map.setFog({ color: "rgb(12,10,18)", "high-color": "rgb(42,28,58)", "horizon-blend": 0.1, "space-color": "rgb(6,5,12)", "star-intensity": 0.4 });
      } catch (e) {}
      try { map.setLight({ anchor: "viewport", color: "#ffd4a8", intensity: 0.5, position: [1.15, 200, 40] }); } catch (e) {}
      var style = map.getStyle(); if (!style || !style.layers) return;
      style.layers.forEach(function (layer) {
        var id = layer.id || "";
        try {
          if (layer.type === "line" && /motorway|trunk|primary/i.test(id)) try { map.setPaintProperty(id, "line-color", "#e8b86a"); } catch (e) {}
          if (layer.type === "fill-extrusion") {
            try { map.setPaintProperty(id, "fill-extrusion-color", "#2a2038"); } catch (e) {}
            try { map.setPaintProperty(id, "fill-extrusion-opacity", 0.9); } catch (e) {}
          }
        } catch (e) {}
      });
      if (!map.getLayer("wn-3d-buildings")) {
        var srcIds = Object.keys(style.sources || {});
        for (var i = 0; i < srcIds.length; i++) {
          try {
            map.addLayer({
              id: "wn-3d-buildings", source: srcIds[i], "source-layer": "building", type: "fill-extrusion", minzoom: 13,
              paint: {
                "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], ["get", "height"], 10], 0, "#1c1624", 25, "#2e2438", 60, "#3d2f4a"],
                "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 10],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
                "fill-extrusion-opacity": 0.9
              }
            });
            break;
          } catch (e) {}
        }
      }
    } catch (e) {}
  }
  function initMap() {
    if (typeof maplibregl === "undefined") {
      status("Map engine failed to load"); hideMapLoading();
      try { if (window.__wnKillSplash) window.__wnKillSplash(); } catch (e) {}
      return;
    }
    var style = STYLES[cfg.mapStyle] || STYLES.dark;
    map = new maplibregl.Map({
      container: "map", style: style, center: [28.0473, -26.2041], zoom: 12.5,
      pitch: cfg.pitch, bearing: 0, attributionControl: true, maxPitch: 70,
      failIfMajorPerformanceCaveat: false, antialias: false, fadeDuration: 0, maxTileCacheSize: 80
    });
    try { map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right"); } catch (e) {}
    var styleAttempts = 0;
    function tryFallback() {
      styleAttempts++;
      if (styleAttempts >= FALLBACK.length) { status("Map tiles unavailable — check internet"); hideMapLoading(); return; }
      status("Switching map style…");
      try { map.setStyle(FALLBACK[styleAttempts]); } catch (e) { tryFallback(); }
    }
    map.on("load", function () { forceResize(); hideMapLoading(); status(""); applyGtaLook(); setTimeout(forceResize, 100); setTimeout(forceResize, 500); });
    map.on("style.load", function () { forceResize(); hideMapLoading(); applyGtaLook(); });
    map.on("error", function () { if (styleAttempts < FALLBACK.length) { status("Map load issue — trying backup…"); tryFallback(); } });
    setTimeout(function () { var ml = el("map-loading"); if (ml && !ml.classList.contains("hide")) tryFallback(); }, 6000);
    if (window.ResizeObserver) new ResizeObserver(forceResize).observe(document.body);
    window.addEventListener("orientationchange", function () { setTimeout(forceResize, 300); });
    window.addEventListener("resize", forceResize);
  }
  function startGps() {
    if (!navigator.geolocation) { status("Geolocation not available"); return; }
    navigator.geolocation.watchPosition(function (p) {
      var c = p.coords;
      onFix(c.longitude, c.latitude, c.accuracy, c.heading, c.speed);
      if (!window._revDone || Date.now() - window._revDone > 45000) {
        window._revDone = Date.now();
        reverse(c.longitude, c.latitude).then(function (n) { if (n) { var pl = el("place"); if (pl) pl.textContent = n.split(",")[0]; } });
        weather(c.latitude, c.longitude);
      }
    }, function (err) { status("Location: " + (err.message || "denied")); }, { enableHighAccuracy: true, maximumAge: 1500, timeout: 12000 });
  }
  bind("form", "onsubmit", function (e) { e.preventDefault(); var q = el("q").value.trim(); if (q) search(q); });
  bind("q", "oninput", function () { el("btnClear").hidden = !el("q").value; });
  bind("btnClear", "onclick", function () { el("q").value = ""; el("btnClear").hidden = true; el("hits").classList.remove("show"); el("hits").innerHTML = ""; });
  bind("cats", "onclick", function (e) {
    var b = e.target.closest("button[data-q]"); if (!b) return;
    el("cats").querySelectorAll("button").forEach(function (x) { x.classList.remove("active"); });
    b.classList.add("active");
    var query = b.dataset.q;
    if (fix) query = query + " near " + fix.lat.toFixed(3) + "," + fix.lng.toFixed(3);
    el("q").value = b.textContent.replace(/^[^\w]+/, "").trim();
    search(query); sfx("search");
  });
  bind("btnLocate", "onclick", function () {
    if (fix && map) { map.flyTo({ center: [fix.lng, fix.lat], zoom: 17, pitch: use3d ? cfg.pitch : 0, duration: 900 }); sfx("tap"); }
    else status("Waiting for GPS…");
  });
  bind("btnNorth", "onclick", function () { if (map) map.easeTo({ bearing: 0, duration: 600 }); sfx("tap"); });
  bind("btnFollow", "onclick", function () { follow = !follow; el("btnFollow").classList.toggle("on", follow); sfx("tap"); });
  bind("btn3d", "onclick", function () {
    use3d = !use3d; el("btn3d").classList.toggle("on", use3d);
    if (map) map.easeTo({ pitch: use3d ? cfg.pitch : 0, duration: 700 }); sfx("tap");
  });
  bind("btnVoice", "onclick", function () {
    cfg.voiceOn = !cfg.voiceOn; save();
    el("btnVoice").textContent = cfg.voiceOn ? "ON" : "OFF";
    if (cfg.voiceOn) speak("Voice guidance on"); else try { speechSynthesis.cancel(); } catch (e) {}
    sfx("ok");
  });
  bind("btnEnd", "onclick", function () { clearRoute(); status("Route ended"); sfx("ok"); });
  bind("btnOverview", "onclick", function () {
    if (!session || !map) return;
    var b = new maplibregl.LngLatBounds();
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
    el("tutorialAgain").checked = false; fillVoices(); sfx("settings");
  });
  bind("btnCloseSettings", "onclick", function () {
    cfg.mapStyle = el("mapStyle").value; cfg.routeColor = el("routeColor").value;
    cfg.accentColor = el("accentColor").value; cfg.units = el("units").value;
    cfg.pitch = +el("pitch").value; cfg.voiceRate = +el("voiceRate").value;
    cfg.voiceURI = el("voiceSel").value; cfg.voiceOn = el("voiceOn").checked;
    cfg.soundsOn = el("soundsOn").checked; cfg.autoNight = el("autoNight").checked;
    if (el("tutorialAgain").checked) cfg.tut = true;
    save(); applyAccent();
    var newStyle = STYLES[cfg.mapStyle];
    if (newStyle && map) {
      var center = map.getCenter(), zoom = map.getZoom(), bearing = map.getBearing();
      map.setStyle(newStyle);
      map.once("style.load", function () {
        map.setCenter(center); map.setZoom(zoom); map.setBearing(bearing);
        map.setPitch(use3d ? cfg.pitch : 0);
        if (session) drawRoute(session.coords);
        applyGtaLook();
      });
    }
    el("settings").classList.remove("show"); sfx("ok");
  });
  bind("pitch", "oninput", function () { el("pitchVal").textContent = el("pitch").value + "°"; });
  bind("btnClearFavs", "onclick", function () { favs.length = 0; recents.length = 0; saveFavs(); saveRecents(); status("Cleared"); });
  setTimeout(function () { try { runStartupSequence(); } catch (e) { try { hideSplash(); } catch (x) {} } }, 200);
  try { initMap(); } catch (e) { status("Map error"); hideMapLoading(); try { hideSplash(); } catch (x) {} }
  try { startGps(); } catch (e) {}
  var bv = el("btnVoice"); if (bv) bv.textContent = cfg.voiceOn ? "ON" : "OFF";
  var first = true;
  var _onFix = onFix;
  onFix = function (lng, lat, acc, heading, speed) {
    _onFix(lng, lat, acc, heading, speed);
    if (first && map) {
      first = false;
      map.flyTo({ center: [lng, lat], zoom: 15.5, pitch: cfg.pitch, duration: 1800 });
    }
  };
})();
