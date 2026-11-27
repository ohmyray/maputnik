import { defineConfig } from "mygo-cli";

export default defineConfig({
  name: "Maputnik",
  identifier: "app.maputnik.desktop",
  version: "3.1.0",
  // Reuses the Vite build already produced for the desktop target.
  frontendDist: "../dist",
  buildCommand: "npm --prefix .. run build:web-desktop",
  // `--mode=desktop` makes Vite serve at base "/" instead of "/maputnik/",
  // which is what the window's "/" resolves to.
  devUrl: "http://localhost:8888",
  devCommand: "npm --prefix .. run start -- --mode=desktop",
  bindings: "../src-ext/mygo.ts",
  out: "build",
});
