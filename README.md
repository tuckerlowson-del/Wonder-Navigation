# Wonder Navigation

**Android update safety:** GitHub APKs are development builds. Android allows an in-place update only when the new APK has the installed app's signing certificate. Never uninstall or clear app data to bypass a signature mismatch.

Phone-first driving map of the real Earth. Streets and places come from OpenStreetMap. Routes come from a public OSRM driving service. Search uses Nominatim. Weather is an Open-Meteo model for the map area. Community hazard reports are stored without an account attached to them.

This repository is primarily the **web** navigation app (MapLibre + OSRM). It also includes an **Android WebView shell** under `android/` so GitHub Actions can produce a **debug APK** you can sideload. That APK is not a from-scratch native map engine and is **not** a Play Store release build.

## What you can do

- Open a 3D globe, then a street map with buildings where the vector style includes them.
- Search any real place, or paste `latitude, longitude`.
- Calculate a driving route from GPS or from a start pin. Times are typical OpenStreetMap speeds, not live traffic.
- Preview the calculated line when GPS is unavailable. The preview is labelled and is not a trip.
- Hear on-device voice prompts (English en-ZA or Afrikaans af-ZA) and short original synthesised tones, including a startup tone and a start-navigation tone.
- Open a journey timeline of the maneuvers the router actually returned.
- Submit, confirm, or dispute a road report. Reports expire. Nothing is pre-seeded.
- Save places and trip notes on this device. An account is optional.

## What this build does not do

- Android: debug APK via GitHub Actions (`android/` WebView shell). Not Android Auto / CarPlay. Not a Play-signed release. The APK loads your **hosted** web app URL (set `server_url` when running the workflow).
- No live traffic feed. The only “traffic” is a report someone submitted.
- No posted speed limits. The public router used here does not return them, so the limit ring stays blank.
- No paid map subscription, and no checkout.
- No fully offline routing. Search, routes, weather, and new map tiles need a network.
- Valhalla, Overpass, and GeoNames are not wired in. They were considered and not combined into this build, so the app does not pretend to query them.
- Satellite imagery, when that style is selected, is Esri World Imagery and must keep its attribution.
- Elevation is an optional terrarium overlay, not a survey of every hill.

## Stack

TanStack Start, React, MapLibre GL, Tailwind, Zustand, Postgres (Neon when deployed, embedded Postgres in local preview).

## Checks that were run in development

- Typecheck (`tsc --noEmit`)
- Production web build
- Browser render of the intro and the live map
- A real route request (public OSRM) from a pin in Gauteng toward Cape Town, in an earlier pass of this app

GPS on a desk without a location permission cannot be verified. Voice depends on the device speech engine. A Play Store release APK was **not** produced. The CI debug APK is a WebView client around the hosted web app.

## GitHub Actions

- `.github/workflows/ci.yml` — typecheck, test, and production **web** build.
- `.github/workflows/android-apk.yml` — builds an Android APK and uploads the `Wonder-Navigation-apk` Actions artifact. Public Releases are updated only when a stable signing key is configured and matches the currently published APK; otherwise the existing releases stay untouched.

### Download the APK

1. Open **Actions** → **Build Android APK**.
2. **Run workflow** → optionally set **server_url** to the HTTPS URL where Wonder Navigation is hosted.
3. Download artifact **Wonder-Navigation-apk**.
4. Use it for a fresh install or test profile unless you have confirmed its signer matches the installed copy. Never uninstall an existing app to get around a signature mismatch.

The APK is a development WebView shell, not Play Store signing. The in-app updater checks that the downloaded APK's signer matches the installed app before it opens Android's installer. Settings → Privacy offers a manual JSON backup/restore for saved `wn_` app data; export it before any action that could delete the app's data.

## Licence of the map data

OpenStreetMap data is © OpenStreetMap contributors, available under the Open Database Licence. Keep the attribution control on the map.
