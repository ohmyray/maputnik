// Batfish 2.4.10's dev HTML template uses `htmlWebpackPlugin` / `webpackConfig`
// template parameters that @rspack/core 2.x HtmlRspackPlugin no longer provides.
// Overlay a Rspack-compatible template after install and before `batfish start`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(siteRoot, "scripts", "batfish-dev-template.ejs");
const target = path.join(
  siteRoot,
  "node_modules",
  "@israyyo",
  "batfish",
  "dist",
  "webpack",
  "html-webpack-template.ejs"
);

if (!fs.existsSync(path.dirname(target))) {
  console.warn("[docs-site] Batfish is not installed yet; skipping dev template sync.");
  process.exit(0);
}

const next = fs.readFileSync(source, "utf8");
const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
if (current !== next) {
  fs.writeFileSync(target, next);
  console.log("[docs-site] Synced Rspack-compatible Batfish dev HTML template.");
}
