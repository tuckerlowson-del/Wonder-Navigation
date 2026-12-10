import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const www = resolve(root, "android/app/src/main/assets/www");
const read = (path) => readFile(resolve(root, path), "utf8");

const html = await read("android/app/src/main/assets/www/index.html");
const provider = await read("android/app/src/main/assets/www/wn-map-provider.js");
const guidance = await read("android/app/src/main/assets/www/wn-guidance.js");
const app = await read("android/app/src/main/assets/www/app.js");
const gradle = await read("android/app/build.gradle.kts");

const providerAt = html.indexOf("wn-map-provider.js");
const guidanceAt = html.indexOf("wn-guidance.js");
const appAt = html.indexOf("app.js");
assert(providerAt >= 0 && guidanceAt > providerAt && appAt > guidanceAt, "Map provider and guidance helpers must load before app.js.");
assert(guidance.includes("normalizeManeuver") && guidance.includes("distanceToManeuverMeters"), "The guidance helper must expose maneuver and route-distance logic.");
for (const legacy of ["wn-patch.js", "wn-map-boot.js", "wn-force-osm.js", "wn-app-fix.js"]) {
  assert(!html.includes(legacy), `Legacy competing map bootstrap ${legacy} must not be loaded.`);
}
assert.equal((app.match(/new maplibregl\.Map\s*\(/g) || []).length, 1, "The app must own one MapLibre map instance.");
assert(provider.includes("window.__NOVANAV_MAP_STYLES"), "The central map style registry is missing.");
assert(provider.includes("Imagery © Esri") && provider.includes("Reference © Esri"), "Satellite/hybrid imagery attribution is missing.");
assert(provider.includes("keyRequired: false"), "The map provider registry must document its no-key configuration.");
assert(gradle.includes('applicationId = "com.wonder.navigation"'), "The Android application ID must remain unchanged.");
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const dynamicIds = new Set(["tutorNext"]); // Injected by the welcome-guide renderer.
const referencedIds = new Set([...app.matchAll(/\bel\("([^"]+)"\)/g)].map((match) => match[1]));
const missingIds = [...referencedIds].filter((id) => !htmlIds.has(id) && !dynamicIds.has(id));
assert.deepEqual(missingIds, [], "Every app.js element reference must exist in the bundled HTML or be explicitly dynamic.");
for (const id of ["tutorialAgain", "detailMeta", "detailPhoto", "detailPhotoImg", "detailPhotoCredit"]) {
  assert(htmlIds.has(id), `Required Android UI element #${id} is missing.`);
}

const forbidden = /https?:\/\/[^\s"'\x60]*(?:basemaps\.cartocdn\.com|maptiler\.com|api\.mapbox\.com|tiles\.stadia\.maps)/i;
const activeFiles = [
  "android/app/src/main/assets/www/index.html",
  "android/app/src/main/assets/www/app.js",
  "android/app/src/main/assets/www/wn-guidance.js",
  "android/app/src/main/assets/www/wn-map-provider.js",
  "android/app/src/main/assets/www/wn-search-fix.js",
  "android/app/src/main/assets/www/wn-nav-seq.js",
  "android/app/src/main/assets/www/wn-features.js",
  "android/app/src/main/assets/www/wn-novanav-brand.js",
];
for (const path of activeFiles) {
  const source = await read(path);
  assert(!forbidden.test(source), `A prohibited keyed basemap URL remains in active asset ${path}.`);
}

const entries = await readdir(www, { withFileTypes: true });
for (const entry of entries) {
  if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
  const source = await readFile(resolve(www, entry.name), "utf8");
  // Compile without executing; this catches syntax errors in the shipped JS.
  new Script(source, { filename: entry.name });
}
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
for (const [index, match] of inlineScripts.entries()) new Script(match[1], { filename: `index.html:inline-${index + 1}` });

console.log("NovaNav Android asset integrity checks passed.");
