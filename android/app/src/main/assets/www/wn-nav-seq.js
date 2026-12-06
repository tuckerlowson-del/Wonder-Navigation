(function () {
  if (window.__wnNavSeqLoaded) return;
  window.__wnNavSeqLoaded = true;

  function playUrl(url, maxMs) {
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (done) return; done = true; resolve(); }
      setTimeout(fin, maxMs || 5000);
      try {
        var a = new Audio(url);
        a.volume = 1;
        a.onended = fin;
        a.onerror = fin;
        var p = a.play();
        if (p && p.catch) p.catch(fin);
      } catch (e) { fin(); }
    });
  }

  function playNavChime() {
    var u = (window.__WN_SOUNDS && window.__WN_SOUNDS.navstart) || "sounds/navstart.mp3";
    return playUrl(u, 6500);
  }

  function playIntro() {
    var u = (window.__WN_SOUNDS && window.__WN_SOUNDS.intro) || "sounds/intro.mp3";
    return playUrl(u, 5000);
  }

  function pickMale() {
    try {
      var voices = speechSynthesis.getVoices() || [];
      var prefer = [/male/i, /david/i, /daniel/i, /mark/i, /google uk english male/i];
      for (var i = 0; i < prefer.length; i++) {
        var v = voices.find(function (x) { return prefer[i].test(x.name); });
        if (v) return v;
      }
      return voices.find(function (v) {
        return /en/i.test(v.lang) && !/female|zira|samantha|karen|moira/i.test(v.name);
      }) || voices[0];
    } catch (e) { return null; }
  }

  function speakMale(text) {
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (done) return; done = true; resolve(); }
      setTimeout(fin, 3500);
      try {
        if (!window.speechSynthesis) { fin(); return; }
        var u = new SpeechSynthesisUtterance(text);
        u.rate = 0.95; u.pitch = 0.85;
        var v = pickMale(); if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } catch (e) { fin(); }
    });
  }

  var introPlayed = false;
  function tryIntro() {
    if (introPlayed) return;
    introPlayed = true;
    playIntro();
  }
  setTimeout(tryIntro, 700);
  ["touchstart", "click", "pointerdown"].forEach(function (ev) {
    document.body.addEventListener(ev, function () {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!window.__wnAC) window.__wnAC = new AC();
        if (window.__wnAC.state === "suspended") window.__wnAC.resume();
      } catch (e) {}
      tryIntro();
    }, { passive: true, once: false });
  });

  var sequenceRunning = false;

  function hideRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none"); } catch (e) {}
    });
  }
  function showRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "visible"); } catch (e) {}
    });
  }

  async function runNavSequence(map) {
    if (sequenceRunning) return;
    sequenceRunning = true;
    try {
      hideRouteLayers(map);
      var st = document.getElementById("status");
      var mt = document.getElementById("maneuverText");
      var sum = document.getElementById("routeSum");
      var jl = document.getElementById("jLeft");
      var je = document.getElementById("jEta");
      if (st) st.textContent = "Fasten your seatbelts…";
      if (mt) mt.textContent = "Fasten your seatbelts";
      if (sum) sum.textContent = "Preparing navigation…";
      if (jl) jl.textContent = "Get ready";
      if (je) je.textContent = "Starting soon";
      await speakMale("Fasten your seatbelts");
      await playNavChime();
      await speakMale("Enjoy and have safe travels");
      showRouteLayers(map);
      if (st) st.textContent = "";
      if (sum) sum.textContent = "Navigation active";
      try {
        if (window.__wnSession) window.__wnSession.pendingReveal = false;
      } catch (e) {}
    } catch (e) {
      showRouteLayers(map);
    }
    sequenceRunning = false;
  }

  function watchMap() {
    var map = window.__wnMap;
    if (!map || map.__wnSeqWatch) return;
    map.__wnSeqWatch = true;
    map.on("sourcedata", function (e) {
      try {
        if (e && e.sourceId === "route") {
          setTimeout(function () {
            if (map.getSource("route")) runNavSequence(map);
          }, 80);
        }
      } catch (err) {}
    });
  }
  setInterval(watchMap, 800);
})();
