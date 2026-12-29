(function () {
  try {
    var stored = window.localStorage.getItem("maputnik-docs-theme");
    var theme =
      stored === "light" || stored === "dark"
        ? stored
        : window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    document.documentElement.dataset.theme = theme;
  } catch (error) {
    // localStorage / matchMedia may be unavailable in embeds and private windows.
  }
})();
