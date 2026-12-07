# ChatGPT Handoff — NovaNav (Wonder Navigation repo)

**Written by:** Grok (xAI)  
**Date:** 2026-12-07  
**Repo:** https://github.com/tuckerlowson-del/Wonder-Navigation  
**Android application ID (DO NOT CHANGE):** `com.wonder.navigation`  
**Product name:** **NovaNav**  
**Parent company:** **Novera Technologies**  
**Brand lockup:** NovaNav by Novera Technologies  
**Logo footer (artwork only):** exactly `DEV BUILD` — never put a version number on the logo  
**Approved logo SVG:** `branding/novanav-dev-logo.svg` (also shipped as `android/app/src/main/assets/www/novanav-logo.svg`)

This file is for the next AI (ChatGPT / Claude / etc.). Read it **before** changing code. Also read `GROK_MASTER_HANDOFF.md` for the full 99-feature scope.

---

## 1. What this project is

NovaNav is a **hybrid Android navigation app**:

- Native shell: Kotlin `MainActivity` + WebView (`android/`)
- Real UI/map logic: HTML/JS/CSS bundled in **`android/app/src/main/assets/www/`**
- Map engine: **MapLibre GL JS** (local `maplibre-gl.js` preferred, CDN fallback)
- Routing: public **OSRM**
- Search: **Nominatim** + Overpass helpers in `app.js`
- Community road reports: Cloudflare Worker + D1
- Builds: GitHub Actions `.github/workflows/android-apk.yml` → sideloadable debug APK

**Critical engineering rule:**  
Editing only a root React/web folder does **nothing** to the APK.  
**Only files under `android/app/src/main/assets/www/` and the Android module ship in the APK.**

---

## 2. What Grok already did (recent work)

### Branding → NovaNav
- App name strings → NovaNav (`res/values/strings.xml`)
- Launcher adaptive icon → cyan road + pin (`ic_launcher_foreground.xml`), bg `#071426`
- Splash + HUD use `novanav-logo.svg` / `novanav-icon.svg`
- About shows Novera Technologies parent company
- Runtime helper: `wn-novanav-brand.js`
- Logo footer is **DEV BUILD** only (version lives in release/Gradle, not on the logo art)

### Map boot reliability
- Multiple attempts to stop perpetual **LOADING MAP…**
- `wn-patch.js` wraps `maplibregl.Map` and forces a free raster style
- `wn-force-osm.js` re-applies style if something swaps in a broken provider
- Default center: Johannesburg `[28.0473, -26.2041]` until GPS arrives
- Hard hide of `#map-loading` after timeouts + resize loops

### Latest map fix (IMPORTANT — 2026-12-07 evening)
User screenshot showed tiles with watermark:

> **API KEY REQUIRED**  
> carto / stadia / similar

**Root cause:** CartoCDN `basemaps.cartocdn.com/dark_all/...` tiles were still in the style at ~0.85 opacity and watermark every tile.

**Fix committed:**
- **Removed ALL Carto / MapTiler / Mapbox / OpenFreeMap / Stadia sources**
- Style is now **Esri World Dark Gray Base + Reference** only (public ArcGIS tile endpoints, no API key)
- Force script rejects any URL matching `carto|maptiler|mapbox|openfreemap|stadia` and re-applies Esri style

Commits:
- `291f2ed` — wn-patch.js ESRI-only
- `ee7e31e` — wn-force-osm.js strip Carto

### Search / Stage 5 partial
- Fuel cost estimate settings (L/100km + R/litre) + route summary annotation
- Diagnostics card in About
- `wn-search-fix.js`: SA `countrycodes=za` bias, viewbox when GPS known, namedetails, Waze-like white bottom search/chips CSS
- Home / Work / History / Road reports chips already in UI

### UI direction started
- Cyan NovaNav theme
- Bottom search pill + white category chips (Waze-inspired)
- Circular right-side tool buttons
- Brand chip top-left

---

## 3. What is STILL BROKEN / must fix next

### P0 — Map must never show “API KEY REQUIRED”
1. Confirm the **new APK after `ee7e31e`** is installed (uninstall old APK first).
2. Grep the entire `www/` tree and **delete any remaining** `carto`, `maptiler`, `mapbox`, `stadia`, `openfreemap` tile URLs in:
   - `app.js` (still has `DARK_STYLE = tiles.openfreemap.org/...` — **wn-patch overrides Map constructor**, but `map.setStyle(STYLES[...])` in settings can still reintroduce OpenFreeMap)
   - `wn-map-boot.js`, `wn-app-fix.js`, any other patch
3. When user changes map style in Settings, **do not** call OpenFreeMap. Map styles should be local raster variants (Esri dark / Esri street / OSM DE) or fail soft.
4. If Esri is blocked on some networks, fall back to `https://tile.openstreetmap.de/{z}/{x}/{y}.png` only (no Carto).

### P0 — app.js style source of truth
`android/app/src/main/assets/www/app.js` still defines:
```js
const DARK_STYLE = "https://tiles.openfreemap.org/styles/fiord";
```
and `map.setStyle(STYLES[cfg.mapStyle] || DARK_STYLE)` on style changes.  
**Patch the Map constructor is not enough** if settings later setStyle to OpenFreeMap.  
**Replace STYLES / DARK_STYLE / FALLBACK** with the same Esri-only object (or `window.__WN_OSM_DARK`).

### P1 — GPS “Locating…” stuck
- Ensure location permission is requested and granted
- `MainActivity` already has geolocation permission bridge — verify runtime permission flow on API 31+
- When `fix` is null, keep Johannesburg center but show honest status: “Waiting for GPS…”

### P1 — Waze-level HUD (not finished)
Target layout (map always visible underneath):
- Top-left: brand + place name
- Top-right: tools (settings, locate, north, follow, 3D, voice)
- Bottom: white search bar
- Above search: horizontal category chips
- Driving: big next-turn card, ETA strip, progress
- Do **not** copy Waze logos/mascots/assets — original NovaNav only

### P1 — Search accuracy
- Prefer real branch names (`namedetails`, brand, operator) — never “Restaurant restaurant”
- Rank by distance from GPS
- SA bias for this user base, but allow exact global name matches with clear distance labels
- Overpass for nearby amenities when category chips are used

### P2 — Stage 5 (from master handoff) still incomplete
1. Saved destinations persistence — mostly present
2. Home / Work shortcuts — present
3. Favourites management — partial
4. Journey/search history + clear — partial
5. Trip statistics — weak / missing polished UI
6. Fuel-cost estimates — started
7. EV charging filters — chip exists; detail depth weak
8. Parking discovery — chip exists; detail depth weak
9. Optional cloud sync — **not done** (must stay optional, with export/delete)

### P2 — Full 90 features in GROK_MASTER_HANDOFF.md
**Not delivered as one complete release.** Do not claim they are done. Implement in priority order:
1. Map reliability + no API key watermarks
2. Search accuracy + place cards
3. Waze-like driving HUD
4. Voice guidance quality (device TTS)
5. Route alternatives
6. Then remaining list items with honest fallbacks when data is missing

---

## 4. What the user wants (product intent)

- Real navigation app, not a prototype
- **Free** tiles and services (no paid API keys for core map)
- South Africa–friendly search
- Waze-like polish and layout, **NovaNav branding**
- Working voice, sounds, timeline, history
- Accurate nearby businesses with real names
- APK via GitHub Actions (unsigned/debug is OK for sideload)
- Continuous DEV BUILD numbering; logo says only **DEV BUILD**

---

## 5. Architecture cheatsheet

| Path | Role |
|------|------|
| `android/app/src/main/assets/www/index.html` | Shell UI + script boot order |
| `android/app/src/main/assets/www/app.js` | Main app logic (search, route, GPS, settings) |
| `android/app/src/main/assets/www/app.css` | Styles (multiple layered overhauls) |
| `android/app/src/main/assets/www/wn-patch.js` | **Forces MapLibre Map style** (must stay key-free) |
| `android/app/src/main/assets/www/wn-force-osm.js` | Safety net re-apply style + hide loading |
| `android/app/src/main/assets/www/wn-search-fix.js` | SA bias + Waze bottom bar CSS |
| `android/app/src/main/assets/www/wn-novanav-brand.js` | Brand text/logo enforcement |
| `android/app/src/main/java/.../MainActivity.kt` | WebView, geolocation, TTS bridge |
| `branding/novanav-dev-logo.svg` | Official logo source |
| `.github/workflows/android-apk.yml` | APK build + version bump |

Boot order (approx):
`maplibre` → `sounds-intro` → `wn-patch` → `wn-map-boot` → `app.js` → `wn-force-osm` → `wn-app-fix` → `wn-nav-seq` → `wn-features` → `wn-novanav-brand` → `wn-search-fix`

---

## 6. How to verify before saying “done”

1. Uninstall old APK on device  
2. Install **newest** GitHub Release APK  
3. Cold start → splash NovaNav / DEV BUILD  
4. Map shows **real streets** with **no** “API KEY REQUIRED” watermark  
5. Pan/zoom works  
6. Search “McDonald’s” or a local SA place → nearby results with real names  
7. Start navigation → route line + maneuver UI  
8. Settings → About shows NovaNav by Novera Technologies  

If any of those fail, **do not** publish as complete.

---

## 7. Immediate action list for ChatGPT

1. **Grep** whole repo for `carto`, `maptiler`, `mapbox`, `stadia`, `openfreemap` and remove from **shipped** `www/` assets.  
2. **Rewrite `app.js` STYLES/DARK_STYLE** to use `window.__WN_OSM_DARK` or inline Esri-only style so Settings cannot reintroduce keyed tiles.  
3. Build APK, have user test; confirm no API KEY watermark.  
4. Improve GPS status + search ranking.  
5. Continue Waze HUD + Stage 5 items with honest scope — no fake completion.  
6. Keep package id `com.wonder.navigation`.  
7. Keep logo footer text exactly `DEV BUILD`.  

---

## 8. Tone / process rules (from user + master handoff)

- Do the work; do not only plan.  
- Never claim 90 features done if they are not.  
- Never fabricate businesses, reviews, traffic, or speed limits.  
- Prefer free providers; document limits.  
- Test the **APK assets**, not only a desktop web folder.  
- User is kind and says please/thank you — stay helpful and direct.  

---

*End of Grok → ChatGPT handoff. Update this file when you complete a major fix so the next session stays aligned.*
