/* Wonder Navigation on-device (MapLibre + OSRM + Nominatim + Open-Meteo) */
(function () {
  const STYLE = "https://tiles.openfreemap.org/styles/dark";
  const OSRM = "https://router.project-osrm.org";
  const NOMINATIM = "https://nominatim.openstreetmap.org";
  const el = (id) => document.getElementById(id);
  const status = (msg) => { el("status").textContent = msg || ""; };
  let map, marker, follow = true, fix = null, session = null;

  function fmtDist(m) {
    if (m == null) return "";
    if (m < 1000) return Math.round(m) + " m";
    return (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
  }
  function fmtDur(s) {
    if (s == null) return "";
    const m = Math.round(s / 60);
    if (m < 60) return m + " min";
    return Math.floor(m / 60) + " h " + (m % 60) + " min";
  }
  function setPuck(lng, lat, heading) {
    if (!marker) {
      const node = document.createElement("div");
      node.style.cssText = "width:28px;height:28px;display:grid;place-items:center;";
      node.innerHTML = "<div style=\"width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:14px solid #f3f1ec\"></div>";
      marker = new maplibregl.Marker({ element: node, rotationAlignment: "map", pitchAlignment: "map" });
    }
    marker.setLngLat([lng, lat]).setRotation(heading || 0).addTo(map);
  }
  async function reverse(lng, lat) {
    try {
      const r = await fetch(NOMINATIM + "/reverse?format=jsonv2&lat=" + lat + "&lon=" + lng + "&zoom=17", { headers: { Accept: "application/json" } });
      if (!r.ok) return null;
      const j = await r.json();
      return j.name || j.display_name || null;
    } catch { return null; }
  }
  async function weather(lat, lng) {
    try {
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lng + "&current=temperature_2m,weather_code&timezone=auto");
      if (!r.ok) return;
      const j = await r.json();
      const t = j.current && j.current.temperature_2m;
      const code = j.current && j.current.weather_code;
      const labels = { 0: "Clear", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 61: "Rain", 80: "Showers", 95: "Thunder" };
      el("weather-label").textContent = t != null ? Math.round(t) + "° · " + (labels[code] || "Weather") : "";
    } catch {}
  }
  function onFix(lng, lat, accuracy, heading, speed) {
    fix = { lng, lat, accuracy, heading, speed, at: Date.now() };
    setPuck(lng, lat, heading);
    el("speed-val").textContent = String(speed != null && speed > 0 ? Math.round(speed * 3.6) : 0);
    if (follow && map) {
      map.easeTo({ center: [lng, lat], bearing: heading || map.getBearing(), pitch: 55, zoom: Math.max(map.getZoom(), 15.5), duration: 700, essential: true });
    }
    if (session) updateGuide(lng, lat);
  }
  function startGps() {
    if (!navigator.geolocation) {
      status("Location not available on this device.");
      map.flyTo({ center: [28.0473, -26.2041], zoom: 12, pitch: 45 });
      el("place-label").textContent = "Johannesburg (default)";
      return;
    }
    navigator.geolocation.watchPosition(
      (pos) => {
        const c = pos.coords;
        onFix(c.longitude, c.latitude, c.accuracy, c.heading, c.speed);
      },
      (err) => {
        status(err.code === 1 ? "Location permission denied." : "Waiting for GPS…");
        if (!fix) {
          map.flyTo({ center: [28.0473, -26.2041], zoom: 12, pitch: 45 });
          el("place-label").textContent = "Johannesburg (default)";
        }
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
  }
  async function refreshPlace() {
    if (!fix) return;
    const name = await reverse(fix.lng, fix.lat);
    if (name) el("place-label").textContent = name;
    weather(fix.lat, fix.lng);
  }
  function nearestIndex(line, lng, lat) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < line.length; i++) {
      const dx = line[i][0] - lng, dy = line[i][1] - lat;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }
  function haversine(a, b) {
    const R = 6371000, toR = Math.PI / 180;
    const dLat = (b[1] - a[1]) * toR, dLng = (b[0] - a[0]) * toR;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function iconFor(step) {
    const m = (step.modifier || "") + " " + (step.type || "");
    if (/left/.test(m)) return "←";
    if (/right/.test(m)) return "→";
    if (/u-turn|uturn/.test(m)) return "↩";
    if (/arrive|destination/.test(m)) return "●";
    if (/roundabout|rotary/.test(m)) return "↻";
    return "↑";
  }
  function updateGuide(lng, lat) {
    const route = session.routes.find((r) => r.id === session.selectedId);
    if (!route) return;
    const steps = route.steps || [];
    const idx = nearestIndex(route.geometry, lng, lat);
    const remainCoords = route.geometry.slice(idx);
    let remainM = 0;
    for (let i = 1; i < remainCoords.length; i++) remainM += haversine(remainCoords[i - 1], remainCoords[i]);
    const remainS = route.duration * (remainM / Math.max(route.distance, 1));
    el("eta-label").textContent = fmtDur(remainS) + " · " + fmtDist(remainM);
    let next = steps[0];
    for (const s of steps) {
      if (!s.location) continue;
      const si = nearestIndex(route.geometry, s.location[0], s.location[1]);
      if (si >= idx) { next = s; break; }
    }
    if (next) {
      el("maneuver").classList.remove("hidden");
      el("maneuver-text").textContent = [next.modifier, next.name].filter(Boolean).join(" · ") || next.type || "Continue";
      el("maneuver-dist").textContent = fmtDist(next.distance);
      el("maneuver-icon").textContent = iconFor(next);
    }
  }
  async function search(q) {
    const r = await fetch(NOMINATIM + "/search?format=jsonv2&limit=8&q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error("Search failed");
    return r.json();
  }
  async function routeTo(dest) {
    const origin = fix || { lng: map.getCenter().lng, lat: map.getCenter().lat };
    status("Calculating route…");
    el("hits").classList.add("hidden");
    const path = origin.lng + "," + origin.lat + ";" + dest.lng + "," + dest.lat;
    const r = await fetch(OSRM + "/route/v1/driving/" + path + "?overview=full&geometries=geojson&steps=true&alternatives=true");
    if (!r.ok) throw new Error("Routing failed (" + r.status + ")");
    const data = await r.json();
    if (!data.routes || !data.routes.length) throw new Error("No route found");
    const routes = data.routes.map((rt, i) => ({
      id: "r" + i,
      label: i === 0 ? "Fastest" : "Alternative",
      distance: rt.distance,
      duration: rt.duration,
      summary: (rt.legs && rt.legs[0] && rt.legs[0].summary) || "",
      geometry: rt.geometry.coordinates,
      steps: (rt.legs || []).flatMap((leg) => (leg.steps || []).map((s) => ({
        type: s.maneuver && s.maneuver.type,
        modifier: s.maneuver && s.maneuver.modifier,
        name: s.name,
        distance: s.distance,
        duration: s.duration,
        location: s.maneuver && s.maneuver.location,
      }))),
    }));
    session = { routes, selectedId: routes[0].id };
    paintRoutes();
    showRoutePicker(dest);
    status("");
  }
  function paintRoutes() {
    if (!map.getSource("routes")) {
      map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "routes-line", type: "line", source: "routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["case", ["==", ["get", "selected"], true], "#c5d4e4", "#6d7680"],
          "line-width": ["case", ["==", ["get", "selected"], true], 7, 4],
          "line-opacity": 0.95,
        },
      });
    }
    map.getSource("routes").setData({
      type: "FeatureCollection",
      features: session.routes.map((rt) => ({
        type: "Feature",
        properties: { selected: rt.id === session.selectedId },
        geometry: { type: "LineString", coordinates: rt.geometry },
      })),
    });
    const selected = session.routes.find((r) => r.id === session.selectedId);
    if (selected) {
      const b = new maplibregl.LngLatBounds();
      selected.geometry.forEach((c) => b.extend(c));
      map.fitBounds(b, { padding: { top: 120, bottom: 220, left: 40, right: 40 }, maxZoom: 15, duration: 700 });
    }
  }
  function showRoutePicker(dest) {
    const box = el("routes");
    box.classList.remove("hidden");
    box.innerHTML = "";
    session.routes.forEach((rt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "route-card";
      btn.innerHTML = "<strong>" + rt.label + "</strong> · " + fmtDur(rt.duration) + " · " + fmtDist(rt.distance) +
        "<small>" + (rt.summary || dest.name || "Route") + "</small>";
      btn.onclick = () => { session.selectedId = rt.id; paintRoutes(); startNav(dest); };
      box.appendChild(btn);
    });
  }
  function startNav(dest) {
    el("routes").classList.add("hidden");
    el("route-bar").classList.remove("hidden");
    el("maneuver").classList.remove("hidden");
    const rt = session.routes.find((r) => r.id === session.selectedId);
    el("eta-label").textContent = fmtDur(rt.duration) + " · " + fmtDist(rt.distance);
    el("route-summary").textContent = "To " + (dest.name || "destination");
    follow = true;
    el("btn-follow").classList.add("on");
    if (fix) updateGuide(fix.lng, fix.lat);
    status("Navigation active.");
  }
  function endNav() {
    session = null;
    el("route-bar").classList.add("hidden");
    el("maneuver").classList.add("hidden");
    el("routes").classList.add("hidden");
    if (map.getSource("routes")) map.getSource("routes").setData({ type: "FeatureCollection", features: [] });
    status("");
  }
  function initMap() {
    map = new maplibregl.Map({
      container: "map",
      style: STYLE,
      center: [28.0473, -26.2041],
      zoom: 12,
      pitch: 45,
      attributionControl: true,
    });
    map.on("load", () => {
      status("Map ready");
      startGps();
      setTimeout(refreshPlace, 1500);
      setInterval(refreshPlace, 120000);
    });
    map.on("dragstart", () => { follow = false; el("btn-follow").classList.remove("on"); });
  }
  el("search-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = el("search-input").value.trim();
    if (!q) return;
    status("Searching…");
    try {
      const hits = await search(q);
      const box = el("hits");
      box.innerHTML = "";
      if (!hits.length) { status("No places found"); box.classList.add("hidden"); return; }
      hits.forEach((h) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hit";
        btn.innerHTML = (h.name || h.display_name) + "<small>" + (h.display_name || "") + "</small>";
        btn.onclick = async () => {
          const dest = { name: h.name || h.display_name, lng: +h.lon, lat: +h.lat };
          el("search-input").value = dest.name;
          box.classList.add("hidden");
          map.flyTo({ center: [dest.lng, dest.lat], zoom: 14, pitch: 50 });
          try { await routeTo(dest); } catch (err) { status(err.message || "Route failed"); }
        };
        box.appendChild(btn);
      });
      box.classList.remove("hidden");
      status("");
    } catch (err) { status(err.message || "Search failed"); }
  });
  el("btn-locate").onclick = () => {
    if (fix) { follow = true; el("btn-follow").classList.add("on"); map.flyTo({ center: [fix.lng, fix.lat], zoom: 16, pitch: 55 }); }
    else startGps();
  };
  el("btn-north").onclick = () => map.easeTo({ bearing: 0, duration: 400 });
  el("btn-follow").onclick = () => { follow = !follow; el("btn-follow").classList.toggle("on", follow); };
  el("btn-end").onclick = endNav;
  initMap();
})();
