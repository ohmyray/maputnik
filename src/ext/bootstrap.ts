import "./styles/ext.css";
import { initDesktopRuntime } from "./runtime";

// Imported for its side effect from src/index.jsx: the host credentials must be
// read before React mounts, so the first render already knows whether it runs
// in the desktop app.
initDesktopRuntime();
