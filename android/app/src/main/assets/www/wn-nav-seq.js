(function () {
  if (window.__wnNavSeqLoaded) return;
  window.__wnNavSeqLoaded = true;

  function settings() { return window.__NOVANAV_CFG || {}; }

  function playUrl(url, maxMs) {
    return new Promise(function (resolve) {
      if (settings().soundsOn === false) { resolve(); return; }
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      var timer = setTimeout(finish, maxMs || 5000);
      try {
        var audio = new Audio(url);
        audio.volume = 1;
        audio.onended = function () { clearTimeout(timer); finish(); };
        audio.onerror = function () { clearTimeout(timer); finish(); };
        var playing = audio.play();
        if (playing && playing.catch) playing.catch(function () { clearTimeout(timer); finish(); });
      } catch (error) {
        clearTimeout(timer);
        finish();
      }
    });
  }

  function speakConfigured(text) {
    return new Promise(function (resolve) {
      if (settings().voiceOn === false) { resolve(); return; }
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      var timer = setTimeout(finish, 4000);
      try {
        if (typeof window.__NOVANAV_SPEAK === "function") {
          window.__NOVANAV_SPEAK(text);
          setTimeout(function () { clearTimeout(timer); finish(); }, 1300);
          return;
        }
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { finish(); return; }
        var utterance = new SpeechSynthesisUtterance(text);
        var cfg = settings();
        utterance.rate = Math.max(0.65, Math.min(1.35, Number(cfg.voiceRate) || 1));
        utterance.pitch = 0.95;
        var voices = speechSynthesis.getVoices() || [];
        var selected = cfg.voiceURI && voices.find(function (voice) {
          return voice.voiceURI === cfg.voiceURI || voice.name === cfg.voiceURI;
        });
        if (!selected) selected = voices.find(function (voice) {
          return /en/i.test(voice.lang) && !/female|zira|samantha|karen|moira/i.test(voice.name);
        }) || voices[0];
        if (selected) utterance.voice = selected;
        utterance.onend = function () { clearTimeout(timer); finish(); };
        utterance.onerror = function () { clearTimeout(timer); finish(); };
        speechSynthesis.speak(utterance);
      } catch (error) {
        clearTimeout(timer);
        finish();
      }
    });
  }

  var sequenceRunning = false;

  function hideRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none"); } catch (error) {}
    });
  }

  function showRouteLayers(map) {
    if (!map) return;
    ["route-glow", "route-line", "route-dash"].forEach(function (id) {
      try { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "visible"); } catch (error) {}
    });
  }

  async function runNavSequence(map) {
    var session = window.__wnSession;
    if (!session || session._navSequencePlayed || sequenceRunning) return;
    session._navSequencePlayed = true;
    sequenceRunning = true;
    try {
      hideRouteLayers(map);
      var status = document.getElementById("status");
      var maneuver = document.getElementById("maneuverText");
      var left = document.getElementById("jLeft");
      var eta = document.getElementById("jEta");
      if (status) status.textContent = "Preparing navigation…";
      if (maneuver) maneuver.textContent = "Fasten your seatbelts";
      if (left) left.textContent = "Route ready";
      if (eta) eta.textContent = "Starting";
      await speakConfigured("Fasten your seatbelts");
      await playUrl((window.__WN_SOUNDS && window.__WN_SOUNDS.navstart) || "sounds/navstart.mp3", 6500);
      await speakConfigured("Have a safe journey");
      showRouteLayers(map);
      if (status) status.textContent = "";
      if (session === window.__wnSession) session.pendingReveal = false;
    } catch (error) {
      showRouteLayers(map);
    } finally {
      sequenceRunning = false;
    }
  }

  function watchMap() {
    var map = window.__wnMap;
    if (!map || map.__wnSeqWatch) return;
    map.__wnSeqWatch = true;
    map.on("sourcedata", function (event) {
      if (!event || event.sourceId !== "route") return;
      if (window.requestAnimationFrame) window.requestAnimationFrame(function () { runNavSequence(map); });
      else setTimeout(function () { runNavSequence(map); }, 80);
    });
  }

  // app.js creates the map before this bundled module loads; use events, not polling.
  watchMap();
  window.addEventListener("load", watchMap, { once: true });
})();
