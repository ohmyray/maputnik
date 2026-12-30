import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pagesRoot = path.join(siteRoot, "src", "pages");

/** Mirrors src/navigation.ts routes. Keep in sync when adding pages. */
const pages = [
  ["开始", "文档概览", "overview.md", "Maputnik Vue + Cordis workspace 文档站的入口与阅读路线。"],
  ["开始", "快速开始", "getting-started.md", "启动 Vue 编辑器、运行测试与构建产物，以及 React 原版编辑器入口。"],
  ["使用指南", "编辑器界面与操作", "usage/editor.md", "Vue 版编辑器三栏布局、工具栏、图层列表、属性面板与地图预览操作说明。"],
  ["使用指南", "图层、属性与数据源", "usage/editing.md", "图层、paint/layout 属性、表达式/函数、过滤器、数据源、样式设置与全局状态编辑指南。"],
  ["使用指南", "渲染器与引擎版本", "usage/engines.md", "MapLibre、Mapbox GL JS v3 / 1.13 / 1.13-webgl2 与 OpenLayers 渲染器选择、令牌、PMTiles 与调试。"],
  ["使用指南", "打开、导出与快捷键", "usage/import-export-shortcuts.md", "样式文件、URL、公共图库、HTML 导出、代码编辑器、全局状态、URL 深链与快捷键。"],
  ["设计文档", "总体架构与分层", "design/architecture.md", "五层依赖方向、workspace 包职责、React 原版与 Vue 重写版共存策略。"],
  ["设计文档", "Cordis 服务层设计", "design/cordis-layer.md", "ctx.style / ctx.spec 状态模型、统一提交流程、撤销历史、源目录插件与事件契约。"],
  ["设计文档", "地图服务层设计", "design/map-layer.md", "ctx.map 后端抽象、引擎切换、样式同步、运行时矢量图层探测、要素查询与检查器。"],
  ["设计文档", "UI 组件与插件化设计", "design/ui-layer.md", "vue-ui 组件分层、ctx.ui 扩展点、面板/工具栏/扩展分组/表达式预设与 data-wd-key。"],
  ["设计文档", "数据流与状态同步", "design/dataflow.md", "一次编辑从 UI 事件到 core、Cordis 服务、地图预览、持久化、URL 状态与撤销重做的完整链路。"],
  ["设计文档", "测试策略与 React 对齐", "design/testing.md", "单元/组件/浏览器回归测试金字塔、Playwright 对齐脚本、data-wd-key 与行为对齐方法。"],
  ["接口参考", "@maputnik/core", "api/core.md", "框架无关逻辑层导出、类型、函数模块与常用 API 签名。"],
  ["接口参考", "@maputnik/cordis", "api/cordis.md", "StyleService 与 SpecService 的方法、属性、事件及 sourceCatalogPlugin / assetCatalogPlugin。"],
  ["接口参考", "@maputnik/map", "api/map.md", "MapService 配置、生命周期、相机/控件、查询/投影、事件、OpenLayersBackend 与预览样式函数。"],
  ["接口参考", "@maputnik/vue-ui", "api/vue-ui.md", "Vue 组件导出、useStyleState / useSpecState、UiService 扩展点、i18n 与样式入口。"],
  ["接口参考", "@maputnik/vue-app", "api/vue-app.md", "应用装配入口、环境变量、App.vue 状态、MapPreview、工具栏布局与示例插件。"],
  ["接口参考", "DOM 契约与 data-wd-key", "api/dom-contracts.md", "React 对齐的 data-wd-key 命名规则、图层/函数/弹窗/表单键清单与无障碍约定。"],
  ["维护指南", "开发环境与仓库结构", "maintenance/development.md", "目录结构、Node/npm 要求、常用脚本、代码风格与提交规范。"],
  ["维护指南", "扩展开发指南", "maintenance/extending.md", "新增核心逻辑、Cordis 插件、面板/工具栏/编辑器分组/表达式预设与事件订阅的扩展步骤。"],
  ["维护指南", "测试与浏览器回归", "maintenance/testing.md", "workspace 单测、类型检查、构建验证、无头 Chromium 回归与新增测试编写规范。"],
  ["维护指南", "提交、发布与推送", "maintenance/release.md", "分支策略、CHANGELOG 更新、提交消息、远端推送与工作区清理清单。"],
  ["维护指南", "文档站维护", "maintenance/docs-site.md", "使用 @israyyo/batfish 的 docs-site 结构、配置、导航/搜索索引、主题样式与部署说明。"],
  ["维护指南", "故障排查", "maintenance/troubleshooting.md", "本地引擎资源缺失、Mapbox 令牌、测试环境、构建失败与常见问题定位。"],
];

const groups = new Map();
for (const [group, title, file, description] of pages) {
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push({ title, file, description });
}

function inlineText(input) {
  return input
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function slugger() {
  const used = new Set();
  return (text) => {
    const base = text
      .trim()
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/`/g, "")
      .replace(/[^\p{L}\p{N}_\s-]/gu, "")
      .replace(/\s/g, "-");
    let slug = base;
    let suffix = 0;
    while (used.has(slug)) {
      suffix += 1;
      slug = `${base}-${suffix}`;
    }
    used.add(slug);
    return slug;
  };
}

function markdownToSections(markdown) {
  const slug = slugger();
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const sections = [];
  let current = { heading: "", anchor: "", parts: [] };
  let inCode = false;
  let fence = "";
  let inToc = false;

  const flush = () => {
    const content = current.parts.join(" ").replace(/\s+/g, " ").trim();
    if (current.heading || content) {
      sections.push({ heading: current.heading, anchor: current.anchor, content });
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inCode) {
        inCode = true;
        fence = marker;
      } else if (marker === fence) {
        inCode = false;
        fence = "";
      }
      continue;
    }
    if (inCode) {
      const text = line.trim();
      if (text && !inToc) current.parts.push(text);
      continue;
    }
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = inlineText(headingMatch[2]);
      const anchor = slug(text);
      if (text === "目录") {
        inToc = true;
        continue;
      }
      if (inToc && level <= 2) inToc = false;
      if (inToc) continue;
      if (level >= 2 && level <= 4) {
        flush();
        current = { heading: text, anchor, parts: [] };
      } else if (level >= 5) {
        current.parts.push(text);
      }
      continue;
    }
    if (inToc || !line.trim() || /^\s*<!--/.test(line)) continue;
    if (/^\s*\[[^\]]+\]:\s+\S+/.test(line)) continue;
    const text = inlineText(
      line
        .replace(/^\s{0,3}>\s?/, "")
        .replace(/^\s{0,3}(?:[-*+]|\d+\.)\s+/, "")
        .replace(/^\s*\|/, "")
        .replace(/\|\s*$/, "")
        .replace(/\s*\|\s*/g, " · ")
    );
    if (text) current.parts.push(text);
  }
  flush();
  if (sections.length === 0) sections.push({ heading: "", anchor: "", content: "" });
  return sections;
}

function normalizePageFile(file) {
  return file.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

function routeFor(file) {
  const withoutExt = normalizePageFile(file).replace(/\.md$/i, "");
  return withoutExt
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/")
    .replace(/^/, "/")
    .concat("/");
}

const documents = [];
for (const group of groups.values()) {
  for (const page of group) {
    const relativeFile = normalizePageFile(page.file);
    const pagePath = path.join(pagesRoot, ...relativeFile.split("/"));
    if (!fs.existsSync(pagePath)) {
      throw new Error(`Missing docs page: ${path.relative(siteRoot, pagePath)}`);
    }
    const markdown = fs.readFileSync(pagePath, "utf8");
    documents.push({
      title: page.title,
      description: page.description,
      url: routeFor(relativeFile),
      sections: markdownToSections(markdown),
    });
  }
}

// 提前验证导航与 Markdown 页面一一对应，避免构建出死链。
const navSource = fs.readFileSync(path.join(siteRoot, "src", "navigation.ts"), "utf8");
const navHrefs = [...navSource.matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1]);
const docUrls = new Set(documents.map((doc) => doc.url));
const missingPages = navHrefs.filter((href) => !docUrls.has(href));
if (missingPages.length) {
  throw new Error(`Navigation entries without markdown pages: ${missingPages.join(", ")}`);
}

const output = { version: 1, documents };
const outputPath = path.join(pagesRoot, "search-index.json");
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(`Generated search-index.json with ${documents.length} documents`);
