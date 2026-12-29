const path = require("node:path");

const rehypeModule = require("./src/rehype-docs-links.ts");
const rehypeDocsLinks = rehypeModule.default || rehypeModule;

const siteRoot = __dirname;

module.exports = function docsSiteConfig() {
  return {
    pagesDirectory: path.join(siteRoot, "src/pages"),
    outputDirectory: path.join(siteRoot, "dist"),
    temporaryDirectory: path.join(siteRoot, ".batfish_tmp"),
    stylesheets: [path.join(siteRoot, "src/styles.css")],
    inlineJs: [{ filename: path.join(siteRoot, "src/theme-init.js") }],
    hijackLinks: true,
    manageScrollRestoration: true,
    jsxtremeMarkdownOptions: {
      wrapper: path.join(siteRoot, "src/components/markdown-wrapper.tsx"),
      rehypePlugins: [rehypeDocsLinks],
    },
  };
};
