(function(){
  try {
    document.title = "NovaNav";
    function setText(sel, text) {
      var n = document.querySelector(sel);
      if (n) n.textContent = text;
    }
    setText("#splash .title", "NovaNav");
    setText("#splash .sub", "by Novera Technologies · DEV BUILD");
    var big = document.querySelector("#splash .logo-big");
    if (big && !big.querySelector("img")) {
      big.innerHTML = '<img src="novanav-logo.svg" width="120" height="120" alt="" style="display:block;margin:0 auto;filter:drop-shadow(0 0 28px rgba(43,214,255,.35))"/>';
    }
    setText("#hud .brand .k", "NovaNav");
    setText("#hud .build-tag", "DEV BUILD");
    var mark = document.querySelector("#hud .logo-mark");
    if (mark) {
      mark.innerHTML = '<img src="novanav-icon.svg" width="28" height="28" alt=""/>';
    }
    document.querySelectorAll(".timeline-eyebrow").forEach(function(el){
      var t = el.textContent || "";
      t = t.replace(/WONDER NAVIGATION/gi, "NovaNav").replace(/WONDER STUDIOS/gi, "NOVERA TECHNOLOGIES");
      el.textContent = t;
    });
    setText("#updateTitle", "NovaNav update");
    setText(".settings-header .timeline-eyebrow", "NovaNav");
    var about = document.getElementById("aboutBuild");
    if (about) about.textContent = "DEV BUILD";
    window.__NOVANAV_BRAND = "NovaNav by Novera Technologies";
  } catch (e) { console.warn("[NovaNav brand]", e); }
})();
