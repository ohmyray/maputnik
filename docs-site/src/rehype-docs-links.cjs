"use strict";

/**
 * Rehype plugin for docs-site Markdown:
 * - append `#` anchor links to h2-h4 headings that already have an id;
 * - open external links in a new tab with `rel="noopener noreferrer"`.
 *
 * Kept as CommonJS (`.cjs`) so Batfish 2.4.10 can require it from
 * `batfish.config.cjs` on every supported Node version and OS, including
 * Node 20 / Windows where requiring a `.ts` config dependency is not supported.
 */
function getNodeText(node) {
  if (typeof node.value === "string") return node.value;
  if (!Array.isArray(node.children)) return "";
  return node.children.map(getNodeText).join("");
}

function addHeadingAnchors(node) {
  if (!node || typeof node !== "object") return;

  if (
    node.tagName &&
    /^h[2-4]$/.test(node.tagName) &&
    node.properties &&
    typeof node.properties.id === "string"
  ) {
    const id = node.properties.id;
    const label = getNodeText(node).trim();
    if (!Array.isArray(node.children)) node.children = [];
    node.children.push({
      type: "element",
      tagName: "a",
      properties: {
        href: `#${id}`,
        className: ["heading-anchor"],
        "aria-label": `指向此标题的链接：${label}`,
      },
      children: [{ type: "text", value: "#" }],
    });
  }

  if (Array.isArray(node.children)) {
    node.children.forEach(addHeadingAnchors);
  }
}

function decorateLinks(node) {
  if (!node || typeof node !== "object") return;

  if (node.tagName === "a" && node.properties) {
    const href = node.properties.href;
    if (typeof href === "string" && /^https?:\/\//.test(href)) {
      node.properties.target = "_blank";
      node.properties.rel = "noopener noreferrer";
    }
  }

  if (Array.isArray(node.children)) {
    node.children.forEach(decorateLinks);
  }
}

module.exports = function rehypeDocsLinks() {
  return (tree) => {
    addHeadingAnchors(tree);
    decorateLinks(tree);
  };
};
