import { useEffect, useState } from "react";

/** Platform-aware shortcut hint: macOS uses ⌘K, Windows/Linux use Ctrl K. */
export function useSearchShortcutLabel(): string {
  const [label, setLabel] = useState("Ctrl K");
  useEffect(() => {
    const platform =
      typeof navigator !== "undefined"
        ? `${navigator.platform || ""} ${navigator.userAgent || ""}`
        : "";
    setLabel(/Mac|iPhone|iPad|iPod/i.test(platform) ? "⌘K" : "Ctrl K");
  }, []);
  return label;
}

export function openDocsSearch(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("maputnik-docs:open-search"));
  }
}
