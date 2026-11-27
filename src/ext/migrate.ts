/**
 * Moves styles the page kept in localStorage onto the desktop host's disk.
 *
 * The editor used to persist to localStorage; the desktop host serves the page
 * from its own origin and keeps styles in the user data directory instead.
 * Anything written under this origin before the switch is copied once, and the
 * copy is idempotent: a style that already exists on disk is kept as it is.
 */

import { apiFetch, desktopRuntime } from "./runtime";

const MIGRATED_KEY = "maputnik:desktop_migrated";
const STYLE_PREFIX = "maputnik:style:";

/** The parts of Storage this module needs, so tests can pass a fake. */
export type StyleStorage = {
  length: number,
  key(index: number): string | null,
  getItem(key: string): string | null,
};

export type StoredStyle = {
  id: string,
  style: unknown,
};

/** Reads every style `maputnik:style:<id>` entry the given storage holds. */
export function collectLocalStyles(storage: StyleStorage): StoredStyle[] {
  const styles: StoredStyle[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key || !key.startsWith(STYLE_PREFIX)) {
      continue;
    }
    const raw = storage.getItem(key);
    if (!raw) {
      continue;
    }
    try {
      styles.push({ id: key.slice(STYLE_PREFIX.length), style: JSON.parse(raw) });
    } catch {
      // A corrupt entry must not stop the rest from being migrated.
    }
  }
  return styles;
}

let pending: Promise<void> | null = null;

/** Runs the migration at most once per page load. */
export function ensureMigrated(): Promise<void> {
  pending ??= migrateOnce();
  return pending;
}

async function migrateOnce(): Promise<void> {
  if (!desktopRuntime() || typeof localStorage === "undefined") {
    return;
  }
  if (localStorage.getItem(MIGRATED_KEY) === "1") {
    return;
  }

  for (const stored of collectLocalStyles(localStorage)) {
    try {
      await apiFetch("/api/styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stored),
      });
    } catch {
      // Existing styles answer 409 and stay untouched; a broken entry or an
      // unreachable host must not block startup.
    }
  }

  try {
    localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    // Quota or privacy mode: the migration simply runs again next time.
  }
}
