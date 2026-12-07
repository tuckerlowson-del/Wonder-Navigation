import { copyFile, mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const source = resolve(root, "node_modules/maplibre-gl/dist");
const target = resolve(root, "android/app/src/main/assets/www");
await mkdir(target, { recursive: true });
for (const file of ["maplibre-gl.js", "maplibre-gl.css"]) {
  const from = resolve(source, file);
  const to = resolve(target, file);
  const info = await stat(from);
  if (info.size < 1000) throw new Error(`MapLibre asset is unexpectedly small: ${file}`);
  await copyFile(from, to);
  console.log(`Bundled ${file} (${info.size} bytes)`);
}
