# Implementation status — 7 December 2026

> This is a progress record for the work carried out against this handoff. It does **not** mark the full 99-capability scope complete.

- Working branch: `novanav/full-99-feature-update`
- Pull request: [#1 — WIP: NovaNav integrated 99-capability update](https://github.com/tuckerlowson-del/Wonder-Navigation/pull/1)
- Target DEV BUILD: `1.5.32`
- Release status: **not merged and not published**. A physical-device test has not been completed.

## Implemented in this branch; CI/device verification still required

- Integrated NovaNav/Novera Technologies runtime branding and the Android launcher label.
- Repaired missing Android WebView DOM elements used by settings and place details; added a static check for JavaScript-to-HTML element references.
- Added Photon autocomplete, recent-search suggestions, cancellation of stale suggestion requests and a configurable nearby-search radius.
- Added saved-place detail snapshots, offline access to those saved details, and an online/offline status indicator. New map tiles, online search and routing still require a network connection.
- Tightened place-photo matching and require reusable licence metadata and visible attribution before showing a photo.
- Added place call, website, copy-address and share actions.
- Added a metric map scale and coordinate-inspection panel.
- Added a privacy-reviewed diagnostic report that omits GPS coordinates and credentials.
- Added South African emergency-number quick access. It opens the phone dialer only; NovaNav does not contact or dispatch emergency services.
- Added a local multi-stop route-plan interface and trip-history preservation. This remains unverified on a physical device and is not a substitute for official road information or lawful, attentive travel.
- Hardened the Cloudflare reports Worker with payload validation, nearby duplicate detection, circular-radius filtering, per-IP report limits and per-device voting limits; added Worker tests.
- Added CI checks for missing DOM references, Android bundled-asset syntax and APK metadata/assets. The Android APK workflow now also runs for the pull request without publishing a release.
- Initial dependency audit findings included high/critical advisories. A CI run of the compatible dependency repair reported zero vulnerabilities, but the lockfile commit and clean follow-up CI run still need confirmation.

## Still outstanding

- The full 99-capability scope is **not complete**.
- No physical Android install/smoke test has been completed.
- Offline map tiles and offline routing are not implemented.
- Authenticated cloud sync and cross-device restore are not implemented.
- There is no official live-traffic feed or authoritative live speed-limit feed.
- The community-report moderation/admin workflow is incomplete.
- A complete routing-provider fallback, full accessibility review, multilingual UI and end-to-end regression suite remain outstanding.
- Do not describe this branch as release-ready until the latest CI and APK validation pass and the app has been tested on a real device.

---

# Wonder Navigation — Master Project Handoff for Grok

**Purpose:** This file is the current source of truth for the next major Wonder Navigation update. Read the entire document before editing anything. The requested update is one large, integrated release: include the existing Stage 5 convenience scope and all 90 additional capabilities below in the same release, not a staged rollout.

**Repository:** https://github.com/tuckerlowson-del/Wonder-Navigation  
**Main branch:** `main`  
**Android application ID:** `com.wonder.navigation`  
**Android implementation:** WebView shell with the bundled web app in `android/app/src/main/assets/www/`. Changes to the root React app alone do not automatically change the APK.  
**Map foundation:** MapLibre + OpenStreetMap/OpenFreeMap, public OSRM routing, Nominatim search, and the Cloudflare D1 road-report service.

---

## 1. What has been built / project history

This is a running project, not a blank-slate demo. Preserve working features and audit the actual current code before replacing anything.

### Existing foundation
- Phone-first real-world map and navigation app.
- MapLibre map rendering with OpenFreeMap vector styles, dark/night styling, 3D building extrusion where the style supplies building data, and satellite imagery through Esri World Imagery with required attribution.
- OpenStreetMap map/place data, Nominatim geocoding/search, and public OSRM driving routes.
- GPS location, map follow controls, compass/north-up controls, 3D tilt, voice guidance, synthesized UI/navigation sounds, maneuver banner, journey progress/timeline, speed display, settings, saved places, recent searches, trip history, home/work shortcuts and local preferences where implemented.
- Android WebView wrapper using application ID `com.wonder.navigation`; GitHub Actions builds a sideloadable debug APK. The APK is not a Play Store signed release and may load either embedded assets or a configured hosted URL depending on workflow input.
- Existing CI workflow: `.github/workflows/ci.yml` runs dependency install, MapLibre Android asset preparation, TypeScript typecheck, JavaScript syntax validation for bundled Android web assets, unit tests and production build.
- Android workflow: `.github/workflows/android-apk.yml` builds the debug APK and calculates the next DEV BUILD version using the Gradle version and Git tags. Preserve and improve this automation rather than bypassing it.

### Earlier project stages and work already requested
- **Maps & visuals:** real map foundation, 3D city/buildings where source data supports them, dark map style, satellite/hybrid/terrain concepts, road labels and visual improvements.
- **Places & discovery:** nearby search, category search, street/name search, autocomplete, place-selection sheet, place details and photos where a suitable source is available, distance/relevance sorting, duplicate handling, and local business search improvements.
- **Driving & navigation:** GPS speed display, route preview, maneuver instructions, voice prompts, ETA/progress, route recalculation and speed-warning concepts. Do not display fabricated speed limits or live traffic. Public OSRM does not provide a reliable posted speed-limit feed.
- **Road safety & reports:** community reports for potholes, flooding, accidents, roadworks, dangerous roads, traffic disruptions and closures; report markers/list, voting, expiry, refresh and a link to SANRAL i-TRAFFIC Gauteng. A Cloudflare Worker and D1 database were added for shared community reports. The Worker has `/health`, `GET /reports`, `POST /reports` and `POST /reports/:id/vote` routes. Earlier smoke checks confirmed the health endpoint and GET query response; do not assume POST/voting has been end-to-end tested until you test them.
- The Cloudflare Worker is `https://wonder-navigation-reports.tuckerlowson.workers.dev`. It stores community reports with expiry and hashed identifiers. Official SANRAL i-TRAFFIC is linked as an external source; it is not currently an in-app live official feed.
- Place search has included OSM/Overpass and Photon/Nominatim strategies, aliases for names such as U-Save, and a fallback to the official store locator when OSM has no matching branch. OSM coverage is incomplete; no search engine can return a business absent from its data sources.

### Important source/version drift that MUST be reconciled
The repository has shown inconsistent version labels in different source files. At the time this handoff was prepared:
- The project history/handoff reports **DEV BUILD v1.5.14** as the latest published APK.
- The checked-in README still says **v1.4.4**.
- The bundled Android `index.html` contains hardcoded **v1.5.0** labels in the splash and HUD.
- `android/app/build.gradle.kts` has a fallback version of **1.5.0**.
- The APK workflow updates the bundled HTML labels during its automatic version step.
- The current APK workflow publishes to a fixed mutable tag named `apk-latest` with a generic release title, and uploads only the unversioned `Wonder-Navigation.apk` artifact even though it creates a versioned copy in the runner. This is not a proper versioned release history. Fix the workflow so each build publishes a unique version tag/release (for example `v1.5.15`) with a versioned APK asset, while also maintaining a clearly identified latest-download pointer if desired. Never overwrite the only historical versioned release.
Audit the actual latest Git tag, GitHub Release, workflow run and APK metadata. Establish one authoritative version source and make the README, app UI, Gradle metadata, release title, tag and APK metadata agree. Never guess the latest build number.

---

## 2. Mandatory engineering and release rules

These are release gates, not optional suggestions.

1. **Audit the whole repository first.** Read the complete project structure, all app entry points, web source, Android bundled assets, Cloudflare Worker, database schema, scripts, manifests, configuration and GitHub Actions. Identify duplicate/legacy implementations and determine which files actually ship in the APK.
2. **Do not make a superficial patch.** Trace each reported issue to its root cause. Fix the root cause and add a regression test.
3. **Run a full error-finding pass before saying the APK is ready.** Run dependency/lockfile checks, formatting/lint where configured, TypeScript checks, all unit/integration tests, Android bundled-JavaScript syntax checks, production web build, Android Gradle build, and any available security/configuration checks. Add missing tests and static checks where appropriate.
4. **Fix every reproducible error found, then rerun the relevant checks.** Repeat the audit/fix/test cycle until there are no known failing checks, no unresolved build errors, and no known critical/high-severity defects. Do not claim “zero errors” merely because one build passed. Report any external service, device-only, API-key or real-GPS test that could not be verified.
5. **Test the actual shipped app.** Verify that the assets inside `android/app/src/main/assets/www/` match the intended web implementation. Do not only test the root web app and then ship stale Android assets.
6. **Test real user journeys end to end:** cold start, map load, location permission, map interaction, search, selecting a result, place detail, route calculation, navigation start/stop, voice, settings, saving a place, report submission, report voting, report refresh, app background/resume, offline/network failure and recovery.
7. **Business/place accuracy is a release blocker.** Search for real nearby businesses and exact streets/addresses. Verify that results are actually nearby, the selected result is the correct branch, distance is correct, duplicate branches are removed, and selecting a result opens the correct coordinates and details. Never substitute a distant branch or parent brand for a closer matching branch without clearly explaining it. Test local searches around Cosmo City/Roodepoort/Johannesburg as well as general searches.
8. **Use resilient alternatives.** For every external provider, document its limits and implement a suitable fallback. Do not let one failed provider make the whole app unusable. Consider compatible sources such as OSM/Overpass, Photon, Nominatim, GeoNames, Wikidata/Wikimedia Commons, Open-Meteo, OSRM and Valhalla where their terms, coverage, rate limits and availability make sense. Do not wire in a service just because it exists; test it and respect its usage policy.
9. **No fabricated data.** Do not invent businesses, coordinates, ratings, opening hours, photos, speed limits, traffic conditions, incidents, routes or reviews. Clearly label estimated, community-submitted, stale, unavailable or externally sourced information.
10. **Google Maps data restriction:** Do not scrape, copy, bulk export or use Google Maps listings, photos, coordinates, reviews or business data to populate OSM or Wonder Navigation. Google content may only be shown through an approved Google API/integration and in compliance with its current terms, attribution, storage and display rules. For the app's own place database use compatible open/licensed sources. The goal is high coverage and accuracy, not an unlawful data copy.
11. **Photos and reviews:** Show real place photos in place details when a permitted provider has them. Store/serve source attribution and licensing information. For reviews, use a provider/API whose terms explicitly permit the intended display; show source, rating count, date and attribution. If no compliant review API is available, show an honest “Reviews unavailable” state and a link to the original review source. Never scrape Google Maps reviews or fabricate review cards.
12. **Performance and reliability:** avoid blocking the UI, uncontrolled polling, duplicate requests, memory leaks, excessive tile/API usage, unsafe localStorage parsing, unhandled promise rejections and stale event handlers. Add request cancellation, timeouts, caching with expiry, backoff and graceful empty/error states.
13. **Security/privacy:** never commit API keys, signing keys, tokens or secrets. Validate all user/server input, protect endpoints against abuse, minimise location retention, explain permissions, and keep private identifiers hashed where appropriate.
14. **Accessibility:** readable contrast, large touch targets, screen-reader labels, scalable text, keyboard support where applicable, and reduced-motion support.
15. **No fake completion.** A feature is complete only when implemented, wired into the actual UI, tested and documented. A button that does nothing, a static mock card, hardcoded example data or a link pretending to be a live feed is not a completed feature.
16. **Keep attribution visible** for OSM and all imagery/data providers. Respect provider rate limits and terms.
17. **Do not remove working functionality** without a clear technical reason and a migration path.

---

## 3. UI/UX direction — Waze-level experience

The user wants the app to feel as close as practical to Waze's driving and discovery experience: highly polished, map-first, simple, colourful, responsive and immediately understandable.

- Rebuild the overall visual hierarchy and interaction patterns to deliver **Waze-level UX parity**: map-first screen, clear floating controls, prominent search/destination entry, compact driving HUD, clear route line, legible next-turn card, ETA/arrival/distance strip, intuitive bottom sheets, strong place cards, obvious report controls and polished transitions.
- The target is a very close functional/layout experience, not a careless imitation. Use Wonder Navigation's own branding, original icons/illustrations and original assets. Do not use Waze logos, mascots, proprietary artwork or copied assets.
- Make the map remain the visual focus. Controls must not cover important map content or one another. Use responsive layouts for small Android screens, landscape and tablets.
- Every panel, tab, button, chip, dropdown, sheet and setting must work. Ensure back navigation and dismiss gestures are predictable.
- Search interaction should feel like a modern navigation app: tapping search opens a dedicated search sheet, keyboard focus is correct, recent/saved destinations are shown, suggestions update as the user types, and selecting a result opens a rich place card with clear actions.
- Improve typography, spacing, icon consistency, motion, loading skeletons, empty states, errors, touch feedback, dark/light/night themes and accessibility.
- The app must look finished, not like a debug prototype. Remove stale build labels, inconsistent styles, placeholder panels and dead controls.

---

## 4. Place search, business details, photos and reviews

This is one of the highest-priority requirements.

- Find actual businesses and correct branches near the user's location, not merely approximate or distant matches.
- Support exact business names, alternate spellings, brand names, branch names, street names, street numbers, suburbs, landmarks, categories and partial queries.
- Use GPS bias and proximity ranking, but do not let GPS bias hide an exact named match. Display distance and suburb/address so the user can judge.
- Search multiple compatible providers with controlled fallback and deduplication. Normal nearby searches should prioritise genuinely nearby places. Exact-name search may expand its search area when necessary, but must clearly label distance.
- Add categories and useful filters: supermarkets, convenience stores, fuel stations, restaurants, pharmacies, hospitals, clinics, police, ATMs, banks, schools, parking, charging, accommodation and public services.
- Place details should include available name, category, full address, coordinates, distance, open status when sourced, phone/site/directions actions, photos, source attribution and reviews only when legally available.
- Photo gallery should support multiple real photos, loading/error fallbacks and attribution. Never display unrelated generic images as if they depict the selected business.
- Review section should show the genuine provider and its terms-compliant review data. If not possible, show a transparent provider link, not fabricated reviews.
- Verify branch-level names. A local branch name must not be overwritten by a generic parent brand if the source provides a branch name.
- Add a “Suggest a missing place / report incorrect place” flow with validation and moderation; do not silently write unverified user submissions into OSM.

---

## 5. Stage 5 — Convenience scope (include in this same big release)

Implement all nine Stage 5 features together with the 90 additions below:

1. Saved destinations with reliable persistence.
2. Home and work shortcuts.
3. Favourites management.
4. Journey/search history with clear, delete and privacy controls.
5. Trip statistics and summaries.
6. Fuel-cost estimates with editable vehicle consumption and fuel price assumptions.
7. EV charging filters and charger details where data is available.
8. Parking discovery and useful parking details where data is available.
9. Cloud-synced preferences and saved data using a free, secure service with user consent, authentication, export and deletion controls. Do not make cloud sync mandatory.

---

## 6. Add these 90 additional capabilities in the same release

Implement all 90 as real, integrated features. You may combine closely related controls where sensible, but do not silently omit items. If an item is impossible because a provider/data source is unavailable, implement a transparent fallback and document the limitation.

### Navigation and route intelligence
1. Multiple route alternatives with clear distance/time comparison.
2. Route preference profiles: fastest, shortest, avoid tolls, avoid highways and avoid unpaved roads where supported.
3. Multi-stop route planning with drag-to-reorder stops.
4. Automatic route recalculation after meaningful deviation.
5. Route overview with full-route fit, stop markers and total trip summary.
6. Lane guidance at junctions where source data supports it.
7. Roundabout exit guidance with correct exit numbering when available.
8. Spoken street names where the device voice engine supports them.
9. Configurable voice language, voice choice, speech rate and volume.
10. Arrival guidance with destination-side/entrance notes when known.
11. Estimated arrival time that updates with route progress.
12. Route progress with remaining distance, time and next stop.
13. Detour preview and confirmation before changing a route when appropriate.
14. Automatic day/night map switching based on local time or light preference.
15. Reroute/recovery when GPS becomes inaccurate or temporarily unavailable.

### Map and visual experience
16. Smooth 2D/3D camera transitions and saved map tilt preferences.
17. Building footprints, 3D extrusions and labels where source data supports them.
18. Terrain/elevation shading with a clear data-source label.
19. Hybrid map mode combining compatible satellite imagery and road labels.
20. Map style selector with dark, light, night, satellite and terrain options where supported.
21. Live map loading indicators that identify tile/network errors.
22. Better road hierarchy, road shields and road-name readability where data exists.
23. Smooth marker animation and clear current-location accuracy halo.
24. Map scale indicator and coordinate inspection tool.
25. Tap-and-hold map pin to inspect coordinates and start a route.

### Search and discovery
26. Search autocomplete for street names, suburbs, addresses and businesses.
27. Recent search suggestions with one-tap reuse.
28. Search by category and subcategory.
29. Nearby search radius control with accurate distance sorting.
30. Search filters for open now, distance, category and available amenities when supported.
31. Search result grouping by category or area.
32. Robust duplicate detection across providers without merging separate branches.
33. Alternate names, abbreviations and typo-tolerant search.
34. Search history controls, including individual deletion and clear-all.
35. Missing-place and incorrect-place suggestion flow with moderation status.

### Place pages and useful information
36. Rich place detail sheet with source, address, distance and available contact details.
37. Real photo gallery with source attribution and image licensing metadata.
38. Place photo viewer with swipe navigation and full-screen viewing.
39. Genuine ratings/reviews integration only through a permitted provider/API.
40. Honest review fallback with provider link when review data cannot be shown.
41. Opening hours and holiday-hours display only when sourced and current.
42. Phone, website, copy-address and share-place actions.
43. Accessibility/amenity information such as wheelchair access when mapped.
44. Place corrections and user-submitted update suggestions.
45. Similar nearby places and alternatives when the selected place is closed/unavailable.

### Road safety and community information
46. Community report detail view with age, type, description and vote status.
47. Report confirmation/dispute voting with server-side validation.
48. Automatic report expiry and stale-report visual treatment.
49. Report clustering at low zoom levels to reduce map clutter.
50. Filters for potholes, floods, accidents, roadworks, closures and traffic reports.
51. Report abuse/spam control and moderation workflow.
52. Duplicate report detection for the same incident/location.
53. Report submission location confirmation and map pin adjustment.
54. Clear distinction between official alerts, community reports and estimated information.
55. Emergency/service quick-access panel with country-appropriate numbers verified from authoritative sources; never imply the app dispatches emergency services.

### Driving tools
56. GPS speedometer with selectable km/h or mph.
57. Average and maximum speed for a trip, with user-controlled trip reset.
58. GPS accuracy indicator and clear warning when the location fix is poor.
59. Speed-warning threshold settings, with sound/vibration options and no fabricated speed-limit data.
60. Compass calibration/status and north-up toggle.
61. Vehicle profile settings for car, motorcycle, bicycle or walking where routing providers support them.
62. Fuel-cost calculator with editable consumption and fuel price assumptions.
63. Trip distance/time summary and export/share.
64. Parking search with parking type and price only when sourced.
65. EV charger discovery with connector/power/status details only when sourced.

### Personalisation and account
66. Customisable map colours and route-line colour.
67. Customisable navigation voice and guidance volume.
68. Configurable dashboard/HUD widgets.
69. Saved personal places with custom labels and notes.
70. Home/work/favourite quick actions on the map screen.
71. Optional account and secure cloud sync.
72. Export and import saved places/settings in a documented format.
73. Delete account/cloud data and clear local history controls.
74. Cross-device preference sync with conflict handling.
75. First-run setup that explains permissions and lets users choose defaults.

### Offline, resilience and performance
76. Cache recently viewed map regions/tiles within provider terms and device storage limits.
77. Offline saved-place list and destination details for previously cached data.
78. Clear offline/network-unavailable status and automatic recovery.
79. Search provider fallback with request timeouts and retry/backoff.
80. Route provider fallback strategy where a compatible alternative is configured.
81. Cache search results with expiry and refresh controls.
82. Cancel obsolete search requests and prevent stale results overwriting newer ones.
83. Reduce battery use with sensible GPS sampling and background limits.
84. Reduce memory usage and avoid repeated map/style initialisation.
85. Add diagnostics screen showing app version, map provider, search/routing status and last errors without exposing secrets.

### Quality, accessibility and sharing
86. Full accessibility pass: contrast, labels, scalable fonts, touch targets and reduced motion.
87. Multi-language UI foundation with English first and South African language expansion where translations are available.
88. Share a destination or route using a safe, validated deep link.
89. In-app feedback/diagnostic report that users can review before sending; remove sensitive tokens and private data.
90. Automated end-to-end regression suite for the main map, search, place details, route, navigation and reports workflows.

---

## 7. NovaNav branding — approved identity

The user has approved the new product and parent-company names:
- **Product/app name:** NovaNav (exact casing).
- **Parent company:** Novera Technologies (exact casing).
- **Brand lockup:** NovaNav by Novera Technologies.
- **Build footer on the requested logo artwork:** exactly `DEV BUILD`. Do not append a version number to this logo footer. The actual app version/build number must still be maintained in app metadata, release notes and any separate version display required by the release workflow.
- **Parent-brand placement:** Novera Technologies mark/wordmark in the upper-right corner of the composed logo.
- **Approved initial vector artwork:** `branding/novanav-dev-logo.svg`. Treat this as the starting approved composition and inspect it before replacing it. It is a scalable vector source, not a raster export.

Implementation requirements:
- Replace user-facing product branding from Wonder Navigation to NovaNav across the Android app, splash screen, launcher assets, in-app header, settings/about page, notifications, website, README and release graphics where appropriate.
- Use Novera Technologies as the parent-company attribution, not as the app name.
- Preserve the Android application ID `com.wonder.navigation` unless a technically justified migration is explicitly planned; changing a package ID can break upgrades and existing app data.
- Generate platform-appropriate launcher icon raster/adaptive assets from the SVG. Do not use the full DEV BUILD lockup as a tiny launcher icon; create a clean icon-only variant from the same visual identity.
- Ensure the composed logo shows the parent Novera Technologies identity in the top-right and the exact footer text `DEV BUILD`, with no build number in that artwork.
- Keep all assets original. Do not use Waze or Google Maps logos, marks, mascots or proprietary artwork.
- Check contrast, clipping and legibility at actual Android sizes and on both dark and light surfaces.

## 8. Required delivery workflow — the new update method

Use this exact workflow for this and future major updates:

1. Read this entire handoff file and inspect the repository before changing code.
2. Produce a short audit checklist of current state, broken items, missing items, version source and test plan.
3. Implement the requested scope as one integrated update on the correct branch. Do not split the requested 99 features into user-facing stages or release separate partial stages. Internally, use small commits if needed, but the final release must contain the complete requested scope.
4. After each logical group, run targeted tests. At the end, run the full repository and Android checks again.
5. Confirm the web source and bundled Android assets are identical in functionality and that the actual APK contains the latest assets.
6. Fix failures and rerun tests until all known failures are resolved. If an external provider prevents a test, state exactly which test and why; do not conceal it.
7. Update this handoff file with implementation status, changed files, provider limitations, test evidence and anything that remains incomplete. Never mark a feature complete without evidence.
8. Commit the completed update to `main` with a clear message. Every new commit that triggers a release build must result in a higher DEV BUILD number than the previous published build.
9. Keep the version number consistent across Gradle, app splash/HUD, README, Git tag, GitHub Release title and APK metadata. Do not reuse a version number.
10. Wait for GitHub Actions CI and Android APK build to finish. Inspect the logs; do not rely only on a green badge.
11. Verify the produced APK exists, has the expected package ID/version/versionCode, installs/builds successfully and contains the updated assets. Publish the APK as a GitHub Release asset with release notes.
12. Before telling the user “here is the APK”, perform the final whole-code audit and confirm the CI, tests, production build, Android build, asset validation and release asset checks passed. Give the direct APK link, release page, exact DEV BUILD version, commit SHA and test summary.
13. Never say the app is perfect or all features work unless each has been tested. Clearly separate automated checks from tests that require the user's physical phone, GPS, location permission or live external providers.

### Mandatory final response to the user
Provide:
- Exact DEV BUILD version.
- Direct APK download link and GitHub Release link.
- Commit SHA.
- List of major implemented capabilities.
- Test commands/checks run and their actual results.
- Any limitations or tests that still require a real device/provider.
- A short list of known issues, or explicitly say none were found by the checks performed (not “no bugs exist”).

---

## 9. Current known constraints and decision rules

- OSM is the core open map data source. Google Maps data must not be copied into OSM or scraped into this app. Use only compatible open/licensed data or permitted official APIs.
- Open data coverage varies by neighbourhood. Build resilient multi-provider search and a missing-place contribution flow, but never fabricate results.
- OSRM public routing and OSM data are not live traffic services. Do not label community reports as live traffic.
- SANRAL i-TRAFFIC portal/hotline is an external official source; only describe an in-app live feed if a real authorised feed is integrated and tested.
- Photos/reviews must be genuine, attributed and legally displayable. No scraped Google reviews/photos.
- API keys and secrets belong in GitHub/Cloudflare secrets, never source control.
- The Android app is a WebView shell. Always validate the packaged Android assets, not only the web preview.
- Preserve the existing Cloudflare community-report backend unless the audit finds a demonstrable security/reliability reason to replace it.
- User's priority is a reliable, accurate, polished app with working controls and correct local businesses—not a large list of decorative buttons.

**End of handoff. Read every section before beginning implementation.**


---

# Street View research and interface follow-up — 19 December 2026

- A narrow, optional place-detail action is implemented on `work/360-interface-refresh`. It appears only when the selected place has valid coordinates, opens the nearest available Google Street View panorama in Google Maps, and tells the user that coverage varies. It is an external handoff, **not** an embedded 360 map or guaranteed imagery.
- The Android implementation uses Google's documented `google.streetview:cbll=lat,lng` intent and falls back to its documented cross-platform Maps panorama URL; it sends the selected place coordinates, not the device GPS position. No Maps SDK/API key or image copying is involved. Source: [Google Maps Intents for Android](https://developer.android.com/guide/components/google-maps-intents).
- Mapillary is not a suitable NovaNav navigation-viewer option under the terms reviewed: its [Terms of Use §5](https://www.mapillary.com/terms) prohibit use with products or applications connected to real-time navigation or route guidance.
- Panoramax is a plausible future open-imagery candidate, not a drop-in guarantee: its federated catalog has per-image `LO 2.0` or `CC-BY-SA 4.0` licensing, mandatory attribution, targeted-query and rate-limit rules, and variable contributor coverage. Verify each image's licence and attribution before any display; do not bulk-scan the catalog. Sources: [Panoramax terms](https://panoramax.fr/mentions-legales) and [federated catalog/API rules](https://explore.panoramax.fr/llms.txt).
- The current change does not alter the operational basemap or reproduce provider imagery. Node JavaScript syntax checks, Android asset-integrity checks, and `git diff --check` pass locally. This sandbox has no npm, Java, Gradle, or Android SDK, so full CI/APK assembly and physical-device testing are still required. It is not release-ready.
