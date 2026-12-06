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
        a.onended = fin; a.onerror = fin;
        var p = a.play(); if (p && p.catch) p.catch(fin);
      } catch (e) { fin(); }
    });
  }

  function playOscRapid6() {
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (done) return; done = true; resolve(); }
      setTimeout(fin, 6000);
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        var ctx = new AC();
        if (ctx.state === "suspended") ctx.resume();
        var now = ctx.currentTime;
        for (var i = 0; i < 36; i++) {
          var t = i * 0.16;
          var f = (i % 3 === 0) ? 988 : (i % 3 === 1) ? 880 : 784;
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = f; g.gain.value = 0.0001;
          o.connect(g); g.connect(ctx.destination);
          var t0 = now + t;
          g.gain.linearRampToValueAtTime(0.22, t0 + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
          o.start(t0); o.stop(t0 + 0.14);
        }
      } catch (e) { fin(); }
    });
  }

  function playOscIntro() {
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (done) return; done = true; resolve(); }
      setTimeout(fin, 4200);
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        var ctx = new AC();
        if (ctx.state === "suspended") ctx.resume();
        var now = ctx.currentTime;
        [{ f: 784, t: 0, d: 0.18 }, { f: 784, t: 0.85, d: 0.16 }, { f: 880, t: 1.9, d: 0.18 }, { f: 988, t: 3.0, d: 0.22 }].forEach(function (tn) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = tn.f; g.gain.value = 0.0001;
          o.connect(g); g.connect(ctx.destination);
          var t0 = now + tn.t;
          g.gain.linearRampToValueAtTime(0.28, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + tn.d);
          o.start(t0); o.stop(t0 + tn.d + 0.03);
        });
      } catch (e) { fin(); }
    });
  }

  function playNavChime() {
    if (window.__WN_SOUNDS && window.__WN_SOUNDS.navstart) return playUrl(window.__WN_SOUNDS.navstart, 6500);
    return playOscRapid6();
  }

  function playIntro() {
    if (window.__WN_SOUNDS && window.__WN_SOUNDS.intro) return playUrl(window.__WN_SOUNDS.intro, 4500);
    return playOscIntro();
  }

  function pickMale() {
    try {
      var voices = speechSynthesis.getVoices() || [];
      var prefer = [/male/i, /david/i, /daniel/i, /mark/i, /google uk english male/i];
      for (var i = 0; i < prefer.length; i++) {
        var v = voices.find(function (x) { return prefer[i].test(x.name); });
        if (v) return v;
      }
      return voices.find(function (v) { return /en/i.test(v.lang) && !/female|zira|samantha|karen|moira/i.test(v.name); }) || voices[0];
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
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) { fin(); }
    });
  }

  setTimeout(function () {
    try { playIntro(); } catch (e) {}
  }, 600);

  var sequenceRunning = false;

  function hideRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
      } catch (e) {}
    });
  }
  function showRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "visible");
      } catch (e) {}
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
      if (st) st.textContent = "Fasten your seatbelts…";
      if (mt) mt.textContent = "Fasten your seatbelts";
      if (sum) sum.textContent = "Preparing navigation…";
      await speakMale("Fasten your seatbelts");
      await playNavChime();
      await speakMale("Enjoy and have safe travels");
      showRouteLayers(map);
      if (st) st.textContent = "";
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

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t) return;
    if (t.id === "btnGoHere" || (t.closest && t.closest("#btnGoHere"))) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!window.__wnAC) window.__wnAC = new AC();
        if (window.__wnAC.state === "suspended") window.__wnAC.resume();
      } catch (e) {}
    }
  }, true);
})();
