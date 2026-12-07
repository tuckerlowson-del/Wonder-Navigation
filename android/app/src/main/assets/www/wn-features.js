(function(){
  try {
    function hideLoading(){var ml=document.getElementById("map-loading");if(ml)ml.classList.add("hide");}
    setTimeout(hideLoading, 4000);
    setTimeout(hideLoading, 8000);
    var fuelCfg = { L: 8, price: 24.5 };
    try {
      var S = JSON.parse(localStorage.getItem("wn_settings")||"{}")||{};
      fuelCfg.L = Number(S.fuelConsumption)||8;
      fuelCfg.price = Number(S.fuelPriceZar)||24.5;
    } catch(e){}
    function wire(){
      var fc=document.getElementById("fuelConsumption");
      var fp=document.getElementById("fuelPriceZar");
      if(fc){ fc.value=fuelCfg.L; fc.onchange=function(){
        fuelCfg.L=Number(fc.value)||8;
        try{var S=JSON.parse(localStorage.getItem("wn_settings")||"{}")||{};S.fuelConsumption=fuelCfg.L;localStorage.setItem("wn_settings",JSON.stringify(S));}catch(e){}
      };}
      if(fp){ fp.value=fuelCfg.price; fp.onchange=function(){
        fuelCfg.price=Number(fp.value)||24.5;
        try{var S=JSON.parse(localStorage.getItem("wn_settings")||"{}")||{};S.fuelPriceZar=fuelCfg.price;localStorage.setItem("wn_settings",JSON.stringify(S));}catch(e){}
      };}
      var di=document.getElementById("diagInfo");
      if(di){
        var tag=(document.querySelector(".build-tag")||{}).textContent||"";
        di.textContent=tag+" · MapLibre "+(typeof maplibregl!=="undefined"?"ready":"missing")+" · OSM tiles";
      }
    }
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", wire);
    else wire();
    setTimeout(wire, 1500);
    var sum=document.getElementById("routeSum");
    if(sum && window.MutationObserver){
      var obs=new MutationObserver(function(){
        var t=sum.textContent||"";
        if(!t || /fuel/i.test(t) || t.indexOf("\u2026")>=0 || t.indexOf("...")>=0) return;
        var m=t.match(/([\d.]+)\s*km/);
        if(!m) return;
        var km=parseFloat(m[1]);
        if(!isFinite(km)||km<=0) return;
        var litres=km*(fuelCfg.L/100);
        var cost=litres*fuelCfg.price;
        sum.textContent=t+" · ~R"+cost.toFixed(0)+" fuel";
      });
      obs.observe(sum,{childList:true,characterData:true,subtree:true});
    }
  } catch(e){ console.warn("[Wonder] features pack", e); }
})();
