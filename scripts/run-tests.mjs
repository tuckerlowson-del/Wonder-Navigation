import { readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const roots = ["src", "scripts", "cloudflare"];
const files = [];

async function walk(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); }
  catch { return; }
  for (const entry of entries) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (/\.(?:test|spec)\.(?:mjs|cjs|js|ts)$/.test(entry.name)) files.push(path);
  }
}

for (const dir of roots) await walk(resolve(root, dir));
files.sort();
if (!files.length) throw new Error("No test files were discovered.");
console.log(`Running ${files.length} test files:\n${files.map((file) => " - " + relative(root, file)).join("\n")}`);

const child = spawn(process.execPath, ["--experimental-strip-types", "--test", ...files], {
  cwd: root,
  stdio: "inherit",
});
child.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
