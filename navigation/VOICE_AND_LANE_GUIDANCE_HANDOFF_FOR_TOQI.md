# NovaNav — Voice, Fork and Lane Guidance Handoff for Toqi

**Status:** Development specification; not an implementation claim.  
**Product:** NovaNav by Novera Technologies  
**Android application ID:** `com.wonder.navigation`

## Objective

Add clear, timely spoken and visual route guidance comparable in usability to mainstream navigation apps. In particular, support natural prompts such as **“Keep left”** and **“Keep right”** when the route genuinely follows the left or right branch at a fork, split, slip road, or junction.

Do not confuse a *branch-choice instruction* with a *lane-level instruction*. They are different data requirements and must be presented accurately.

## 1. Guidance types and wording

### A. Route branch / fork guidance (implement when supported by route geometry)

Examples:
- “Keep left.”
- “Keep right.”
- “Keep straight.”
- “Take the left exit.”
- “Take the right exit.”
- “At the fork, keep left/right.”

Use these only when the active route geometry and routing response reliably identify the correct continuation through the split. Derive the instruction from route shape, connected road geometry, and route step metadata—not from a guessed screen direction.

### B. Lane-level guidance (only with genuine lane metadata)

Examples:
- “Keep in the left lane.”
- “Use the right two lanes.”
- “Move into the centre lane.”

Only show or speak lane-specific instructions when the routing provider or a verified map-data source supplies lane connectivity / lane guidance for that exact manoeuvre. Do not infer lane count, lane arrows, or lane positions from road width, map styling, or a simple left/right route turn.

If lane metadata is unavailable, provide the supported manoeuvre or fork instruction instead. Never label a branch instruction as a lane instruction.

## 2. Timing and presentation

- Announce manoeuvres early enough for a driver to react safely; use route distance, current speed where reliable, and manoeuvre complexity to schedule prompts.
- Provide a concise advance prompt, then a nearer confirmation where useful. Avoid repeating the same instruction excessively.
- Recalculate prompt timing when the route changes, GPS accuracy changes, or the user passes a manoeuvre.
- Keep spoken wording short and unambiguous. Do not issue late or contradictory prompts.
- Pair voice prompts with a clear visual manoeuvre card / arrow. Show a lane diagram only when real lane metadata exists.
- Make voice guidance respect the app's mute and audio settings, and avoid cutting off important system audio unnecessarily.
- Support accessibility: readable text, clear contrast, scalable UI, and no reliance on colour alone.
- If GPS confidence is poor or the route step is uncertain, suppress speculative instructions and show a neutral “Guidance temporarily unavailable” state rather than guessing.

## 3. Routing and data integration

First inspect the existing Android WebView app and current routing pipeline (MapLibre GL JS, OSRM, current route-step data, and any existing instruction parser). Identify what the active provider actually returns.

For each route step, normalize only fields that exist, such as:
- manoeuvre type / modifier;
- step name and road reference;
- distance to manoeuvre;
- geometry and next-step geometry;
- exit number, only if supplied;
- lane guidance / lane connectivity, only if supplied by a source that documents it.

OSRM turn instructions may support turn / roundabout / fork-like manoeuvres depending on profile and response data, but do not assume OSRM supplies lane-level guidance. Document any provider limitations. Do not fabricate data or silently substitute guessed values.

If the current provider cannot reliably distinguish a fork or provide lane guidance, report the gap and propose a compatible data/provider upgrade as a separate, evidence-backed recommendation. Do not introduce a paid API or new account dependency without documenting the cost, licensing, privacy, and configuration impact.

## 4. Safety and reliability rules

- Never tell the driver to change lanes unless the source supports that instruction and the manoeuvre context is verified.
- Never invent lane count, lane arrows, exit number, traffic conditions, speed limits, or road restrictions.
- Do not encourage abrupt manoeuvres. Prompts must be early, calm, and consistent with the route.
- When the route is ambiguous, prefer a generic turn / continue instruction or suppress the prompt.
- Do not let stale instructions survive a reroute.
- Keep navigation usable if voice synthesis is unavailable; visual guidance must continue.
- Do not claim Waze/Google Maps parity unless tested and supported by actual data.

## 5. Toqi inspection and APK evidence

The previous NovaNav trailer appeared to show the correct app layout even though the user does not recall providing in-app screenshots. This suggests Toqi may have had access to project assets, source code, a browser/device preview, an APK inspection capability, or another visual reference—but the source is not yet verified.

Before implementation, inspect the tools and context actually available to this task:
1. Check whether an Android emulator, device-control tool, APK install/launch tool, browser preview, screenshot tool, or project-file viewer is available.
2. Inspect the repository's actual Android app assets and current UI implementation. Record which files or preview were used to establish the current layout.
3. If an APK and a compatible emulator/device are available, install and launch the APK and capture genuine screenshots of the current app. Do not imply the APK was run if only source files or static assets were inspected.
4. If runtime access is not available, state that clearly and use source inspection plus existing project assets; request the APK or screenshots only if needed.
5. Explain in the handoff report how the trailer's accurate UI was sourced. Do not guess that Toqi secretly opened or ran the APK.

Use screenshots only as evidence and visual reference. Do not alter the app's actual design merely to match a fabricated trailer scene.

## 6. Required implementation workflow

1. Audit the complete existing route-step and voice-guidance code before changing it.
2. Trace the exact data source for every instruction and identify unsupported fields.
3. Implement branch guidance separately from lane-level guidance.
4. Add a reusable manoeuvre normalization layer so provider-specific values do not leak throughout the UI.
5. Add prompt scheduling, deduplication, reroute cancellation, GPS-confidence handling, and voice/mute integration.
6. Add visual guidance states for supported manoeuvres and a safe fallback for unsupported / uncertain cases.
7. Keep changes in the Android app that actually ships in the APK: `android/app/src/main/assets/www/` and the relevant Kotlin bridge where required. Do not make root React-only changes and assume they ship in the APK.
8. Preserve package ID `com.wonder.navigation`, existing app identity, and current working features.
9. Update `VERSION` on every commit, incrementing the DEV BUILD number. The logo footer wording must remain exactly `DEV BUILD` (no number).
10. Do not merge PR #1. Do not publish a beta or release without explicit approval.

## 7. Acceptance tests

Test with real route-step responses and, where possible, a real device or emulator:

- A route that takes the left branch at a fork announces “Keep left” at an appropriate distance.
- A route that takes the right branch at a fork announces “Keep right.”
- A route continuing straight does not produce a false left/right prompt.
- Ordinary left/right turns remain distinct from fork prompts.
- Lane-specific wording and lane diagrams are absent when lane metadata is missing.
- When lane metadata is present and validated, the correct lane guidance is displayed and spoken.
- Rerouting cancels old prompts and uses the new route.
- Poor GPS accuracy does not trigger speculative instructions.
- Muted voice still leaves visual guidance functional.
- Voice synthesis failure does not crash navigation.
- Prompts are not duplicated or spoken after the manoeuvre has been passed.
- Test both portrait and landscape if supported, and check text scaling / accessibility.
- Verify no regression to search, route calculation, map rendering, location permission, GPS retry, or existing navigation controls.

## 8. Required report back

Return:
- files changed and why;
- actual routing fields used for each instruction type;
- provider limitations and any assumptions;
- whether the APK was actually installed/launched, and what tool/device was used;
- genuine screenshots or a clear statement that runtime screenshots could not be captured;
- test cases run and exact results;
- remaining blockers and recommended next steps.

Do not mark this complete based on a successful build alone. Physical-device navigation testing is still required.
