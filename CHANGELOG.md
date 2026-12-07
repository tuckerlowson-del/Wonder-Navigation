## DEV BUILD — Stage 3: Driving & navigation

- Added GPS speed-limit lookup from mapped OpenStreetMap road tags; missing limits remain clearly unavailable.
- Added configurable overspeed threshold, spoken warning, optional short sound and vibration.
- Added average and maximum trip speed, GPS accuracy display, and local trip telemetry.
- Added alternative-route switching, off-route detection and automatic recalculation.
- Added lane hints when the router returns usable lane data.
- Tightened nearby business search to 3 km, made distance the primary sort key, and narrowed the geocoder search area to prioritise close branches.
- Speed-limit and lane data depend on local OpenStreetMap/router coverage; no unsupported values are invented.

## DEV BUILD — Phase 2: Places & discovery

- Faster progressive nearby search, with local OpenStreetMap results added as they arrive.
- Added pharmacy, supermarket, hotel, EV charging and ATM discovery.
- Waze-inspired place-selection sheet and navigation HUD.
- Place photos use Wikimedia Commons, Wikipedia and Openverse with source attribution.
- Google Maps link opens current public ratings and reviews; no unverified ratings are shown in-app.
- Applied the blank-panel safeguard across dynamic UI panels.
- Dark 3D City map with coloured building extrusions and building labels.
- Reduced map rendering overhead and bounded slow search/photo requests.

# Changelog

## 2026-12-06

- Published the Wonder Navigation web app.
- Named the product Wonder Navigation across the interface, icon, and copilot.
- Journey timeline lists maneuvers returned by the router.
- Startup and start-navigation tones are synthesised in the browser. They are not recorded sample packs.
- Documented that this repository does not produce a native Android APK.
