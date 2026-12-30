(function () {
  try {
    let stored = window.localStorage.getItem("maputnik-docs-theme");
    let theme =
      stored === "light" || stored === "dark"
        ? stored
        : window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    document.documentElement.dataset.theme = theme;
  } catch (_error) {
    // localStorage / matchMedia may be unavailable in embeds and private windows.
  }
})();
