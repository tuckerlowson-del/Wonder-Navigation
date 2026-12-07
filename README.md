# NovaNav

**NovaNav by Novera Technologies**  
**Android application ID:** `com.wonder.navigation`  
**Next integrated release target:** `DEV BUILD v1.5.32` (not published yet)  
**Last published main-branch release audited:** `v1.5.31`

NovaNav is a phone-first real-world map and navigation application. It uses MapLibre for rendering, OpenStreetMap-compatible data for places and roads, public routing/geocoding services, and a Cloudflare D1-backed community road-report service.

## Architecture

- **Android app:** a native Android WebView shell. The shipped web UI is bundled in `android/app/src/main/assets/www/`.
- **Default APK behaviour:** loads the bundled Android assets. The optional `server_url` workflow input can point the shell at a hosted HTTPS UI.
- **Separate web source:** the root React/TanStack application is a separate implementation. Editing it alone does not update the bundled Android app.
- **Map rendering:** MapLibre GL.
- **Vector map styles:** OpenFreeMap public styles (no API key).
- **Satellite, hybrid and terrain layers:** Esri services with attribution shown on the map.
- **Place search:** OpenStreetMap/Overpass, Photon and Nominatim, with nearby-first ranking and broader exact-name search.
- **Routing:** public OSRM driving service.
- **Weather:** Open-Meteo.
- **Community reports:** Cloudflare Worker at [wonder-navigation-reports](https://wonder-navigation-reports.tuckerlowson.workers.dev), backed by D1.
- **Android package:** `com.wonder.navigation` is intentionally preserved to avoid breaking existing installations and app data.

## Current app foundation

The Android app includes a map-first screen, GPS location, 2D/3D camera controls, vector building extrusions where source data supports them, place search, place details, route alternatives, voice guidance, manoeuvre/timeline UI, speed display, mapped speed-limit warnings where OSM data exists, saved Home/Work locations, favourites, recent searches, trip history, fuel estimates, and community road reports.

The current feature branch additionally contains Photon autocomplete, a configurable nearby-search radius, licensed-photo matching, call/website/copy/share place actions, offline saved-place details, a metric scale, coordinate inspection, a multi-stop route-plan interface, South African emergency-number quick access, and a privacy-reviewed diagnostic report. These additions are pending CI and physical-device verification and are not yet part of a published APK.

Saved places and preferences are stored locally on the device. The app does not claim to provide live traffic or official emergency dispatch.

## Data accuracy and limitations

- OpenStreetMap coverage varies by neighbourhood. A missing business cannot be invented; exact-name searches can expand beyond the nearby radius and show their actual distance.
- OSRM is a public routing service, not a live traffic feed. Route times are estimates based on its routing data.
- Posted speed-limit information is only shown when a compatible OSM `maxspeed` tag is mapped. It is not an authoritative live speed-limit service.
- Community reports are user-submitted and are not official alerts. SANRAL i-TRAFFIC remains an external official source, not an in-app live feed.
- South African emergency quick access opens the phone dialer for the displayed numbers; NovaNav does not place calls automatically or dispatch responders.
- Vehicle-routing features are for people who are legally permitted and appropriately licensed to operate the relevant vehicle. Do not use them to drive if you are not legally allowed to do so.
- NovaNav does not scrape Google Maps listings, photos, coordinates or reviews. Reviews are not copied into the app; an external provider link may be offered instead.
- Place photos are shown only when a source returns a matching image with reusable licence metadata and attribution. If no suitable photo is found, the photo area remains empty.
- Offline saved-place details are stored locally. New map tiles, online search, weather and routing still require a network connection. No offline routing is claimed.
- Secure cloud sync is not enabled until an authenticated service and user-consent flow are configured. Local data remains available on the device and can be backed up through the app's local backup tools.
- The GitHub Actions APK is a debug/sideload build, not a Play Store release. Unless stable signing secrets are configured, a later debug APK may not install as an in-place update over an APK signed with a different debug key.

## Versioning and releases

- `VERSION` is the authoritative semantic DEV BUILD version.
- Gradle reads the same file for local builds.
- The Android workflow refuses to publish a version older than the latest versioned Git tag.
- Each published build receives a unique version tag and a versioned APK asset. A separate `apk-latest` release is maintained only as a clearly labelled latest-download pointer.
- The version is also exposed in Android package metadata and in the app's About screen. The composed logo footer remains exactly `DEV BUILD`; it does not include the version number.

## Development checks

Run from the repository root:

```sh
npm ci
npm run lint
npm run check:auth
npm run check:android-assets
npm run typecheck
npm test
npm run build
```

The Android workflow additionally runs Gradle to assemble the debug APK and validates the package/version and bundled assets before publishing. A successful CI build does not replace testing on a physical Android device with real GPS, permissions, voice output, background/resume behaviour and live external providers.

## GitHub Actions

- `.github/workflows/ci.yml` — lint, auth invariants, bundled Android asset checks, TypeScript checks, Android JavaScript syntax checks, all discovered test files and the production web build.
- `.github/workflows/android-apk.yml` — bundles MapLibre, builds the Android debug APK, validates its metadata/assets and publishes a versioned GitHub Release plus the latest-download pointer.

The Android APK is published as a direct `.apk` asset, not a ZIP. Use the versioned release asset when you need a reproducible build.

## Map-data attribution

OpenStreetMap data is © OpenStreetMap contributors and is available under the Open Database Licence. Esri imagery/topographic layers and all third-party photos retain their required attribution and licence information.
