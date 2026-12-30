// Batfish 2.4.10's dev HTML template uses `htmlWebpackPlugin` / `webpackConfig`
// template parameters that @rspack/core 2.x HtmlRspackPlugin no longer provides.
// Overlay a Rspack-compatible template after install and before `batfish start`.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(siteRoot, "scripts", "batfish-dev-template.ejs");
const requireFromSite = createRequire(import.meta.url);

function resolveBatfishRoot() {
  try {
    const packageJson = requireFromSite.resolve("@israyyo/batfish/package.json");
    return path.dirname(packageJson);
  } catch {
    // Fallback for npm install layouts where package.json is not resolvable
    // directly or the package is not installed yet.
    const fallback = path.join(siteRoot, "node_modules", "@israyyo", "batfish");
    return fs.existsSync(fallback) ? fallback : null;
  }
}

const batfishRoot = resolveBatfishRoot();
if (!batfishRoot) {
  console.warn("[docs-site] Batfish is not installed yet; skipping dev template sync.");
  process.exit(0);
}

const target = path.join(
  batfishRoot,
  "dist",
  "webpack",
  "html-webpack-template.ejs"
);

if (!fs.existsSync(path.dirname(target))) {
  console.warn("[docs-site] Batfish template directory is missing; skipping dev template sync.");
  process.exit(0);
}

const normalizeNewlines = (value) => value.replace(/\r\n?/g, "\n");
const next = fs.readFileSync(source, "utf8");
const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
if (normalizeNewlines(current) !== normalizeNewlines(next)) {
  fs.writeFileSync(target, next);
  console.log("[docs-site] Synced Rspack-compatible Batfish dev HTML template.");
}
