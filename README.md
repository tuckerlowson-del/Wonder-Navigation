# Wonder Navigation

**Current Android build: DEV BUILD v1.4.4** (debug APK; not Play Store signed).

Phone-first driving map of the real Earth. Streets and places come from OpenStreetMap. Routes come from a public OSRM driving service. Search uses Nominatim. Weather values use Open-Meteo forecast data and are credited beside the displayed values. Community hazard reports are stored without an account attached to them.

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
- Satellite imagery, when selected, is Esri World Imagery; keep the map attribution visible. Weather uses the public Open-Meteo API. Its data licence is CC BY 4.0, but its Free API terms allow non-commercial use only and define commercial products or promotional activities as commercial. A free-to-users app is not automatically non-commercial; verify eligibility or use a commercial plan before promotion or commercial operation. See [third-party notices](THIRD_PARTY_NOTICES.md).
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
- `.github/workflows/android-apk.yml` — builds a **debug APK** from `android/` and uploads artifact `Wonder-Navigation-debug`.

### Download the APK

1. Open **Actions** → **Build Android APK**.
2. **Run workflow** → set **server_url** to the HTTPS URL where Wonder Navigation is hosted.
3. Download artifact **Wonder-Navigation-debug**.
4. Install on a phone that allows unknown sources.

The debug APK uses the standard Android **debug** keystore (sideload OK). It is not Play Store signing. The APK is a native shell; the map UI still loads from your hosted web app.

## Licence of the map data

OpenStreetMap data is © OpenStreetMap contributors, available under the Open Database Licence. Keep the attribution control on the map.
