interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, any>;
  children?: HastNode[];
}

function getNodeText(node: HastNode): string {
  if (typeof node.value === "string") return node.value;
  if (!Array.isArray(node.children)) return "";
  return node.children.map(getNodeText).join("");
}

function addHeadingAnchors(node: HastNode): void {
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

function decorateLinks(node: HastNode): void {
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

export default function rehypeDocsLinks() {
  return (tree: HastNode): void => {
    addHeadingAnchors(tree);
    decorateLinks(tree);
  };
}
