/**
 * 文档站一致性检查（零依赖，可在任意 Node 18+ 环境运行）：
 * 1. navigation.ts 的每个条目都指向存在的 Markdown 页面，且覆盖全部页面；
 * 2. 每篇 Markdown 都有 front matter（title/description）、H1 与成对代码围栏；
 * 3. 站内 Markdown 链接都能解析到现有页面；
 * 4. 文档不包含本机绝对路径或内部环境标识（保证跨机器/跨平台可读）；
 * 5. 各 workspace 包的公共导出都在对应 API 文档中被提及；
 * 6. generate-search-index.mjs 中的页面元数据与导航/页面文件保持同步；
 * 7. 文档站与 Vue workspace 的 npm 脚本不依赖 POSIX 专用 shell 命令，路径归一化在 Windows 路径下成立。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.dirname(siteRoot);
const pagesRoot = path.join(siteRoot, "src", "pages");
const navigationFile = path.join(siteRoot, "src", "navigation.ts");
const searchIndexScript = path.join(siteRoot, "scripts", "generate-search-index.mjs");

const errors = [];
let internalLinkCount = 0;
let documentedExportCount = 0;

/**
 * 文档可移植性规则：命中说明文档写死了某台机器/某个私有环境的路径或标识。
 * 占位符（如 `<name>`、`<project>`、`...`）与相对路径不命中。
 */
const portabilityRules = [
  {
    name: "macOS / Linux 用户目录绝对路径",
    re: /\/(?:Users|home)\/(?!<)[A-Za-z0-9._-]+\//g,
  },
  {
    name: "Windows 用户目录 / 工作区绝对路径",
    re: /[A-Za-z]:\\(?:Users|Workspace)\\(?!<)/gi,
  },
  {
    name: "内部设备或环境 ID",
    re: /(?:client:\d{4,}:\d+|DESKTOP-[A-Z0-9]{4,})/g,
  },
  {
    name: "POSIX 临时目录绝对路径",
    re: /(?:^|[\s`'"(])\/tmp(?:\/|\b)/g,
  },
];

function relativePosixFor(pathImpl, from, to) {
  return pathImpl.relative(from, to).split(pathImpl.sep).join("/");
}

function relativePosix(from, to) {
  return relativePosixFor(path, from, to);
}

function walk(dir, predicate, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, predicate, acc);
    else if (predicate(full)) acc.push(full);
  }
  return acc;
}

const pageFiles = walk(pagesRoot, (file) => file.endsWith(".md")).sort();
const pageByRelative = new Map(
  pageFiles.map((file) => [relativePosix(pagesRoot, file), file]),
);
const pageSet = new Set(pageByRelative.keys());

/** 把站内路由（如 /api/core/）映射到相对 pages 目录的 Markdown 文件。 */
function routeToPageRelative(route) {
  const clean = decodeURIComponent(route.split(/[?#]/, 1)[0]);
  if (clean === "" || clean === "/") return null; // 首页由 src/pages/index.js 提供
  if (!clean.startsWith("/")) return undefined;
  const withoutSlash = clean.replace(/^\/+|\/+$/g, "");
  const withExt = withoutSlash.endsWith(".md") ? withoutSlash : `${withoutSlash}.md`;
  return withExt;
}

function parseFrontMatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (field) {
      let value = field[2].trim();
      if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
      data[field[1]] = value;
    }
  }
  return data;
}

// ---------------------------------------------------------------------------
// 1. 导航条目解析与校验
// ---------------------------------------------------------------------------
const navigationSource = fs.readFileSync(navigationFile, "utf8");
const navItems = [];
const navItemRe = /title:\s*"([^"]+)",\s*href:\s*"([^"]+)",\s*sourcePath:\s*"([^"]+)"/g;
for (const match of navigationSource.matchAll(navItemRe)) {
  navItems.push({ title: match[1], href: match[2], sourcePath: match[3] });
}

const navByHref = new Map();
const navBySourcePath = new Map();
for (const item of navItems) {
  if (navByHref.has(item.href)) errors.push(`navigation.ts 重复 href: ${item.href}`);
  if (navBySourcePath.has(item.sourcePath)) errors.push(`navigation.ts 重复 sourcePath: ${item.sourcePath}`);
  navByHref.set(item.href, item);
  navBySourcePath.set(item.sourcePath, item);

  const expectedRelative = routeToPageRelative(item.href);
  if (!expectedRelative) {
    errors.push(`导航条目 ${item.title} 的 href 不是文档路由: ${item.href}`);
    continue;
  }
  if (!pageSet.has(expectedRelative)) {
    errors.push(`导航条目 ${item.title} 指向不存在的页面: ${item.href} → src/pages/${expectedRelative}`);
  }
  const actualSourcePath = relativePosix(repoRoot, path.join(pagesRoot, expectedRelative));
  if (item.sourcePath !== actualSourcePath) {
    errors.push(
      `导航条目 ${item.title} sourcePath 不一致: 写了 ${item.sourcePath}，应为 ${actualSourcePath}`,
    );
  }
}

for (const relative of pageSet) {
  if (!navBySourcePath.has(`docs-site/src/pages/${relative}`)) {
    errors.push(`Markdown 页面未登记到 navigation.ts: src/pages/${relative}`);
  }
}

// ---------------------------------------------------------------------------
// 2. Markdown 页面检查（front matter / H1 / 代码围栏 / 站内链接）
// ---------------------------------------------------------------------------
for (const relative of pageSet) {
  const file = pageByRelative.get(relative);
  const text = fs.readFileSync(file, "utf8");
  const frontMatter = parseFrontMatter(text);
  if (!frontMatter) {
    errors.push(`${relative}: 缺少 front matter`);
  } else {
    for (const key of ["title", "description"]) {
      if (!frontMatter[key]) errors.push(`${relative}: front matter 缺少 ${key}`);
    }
    const nav = navBySourcePath.get(`docs-site/src/pages/${relative}`);
    if (nav && frontMatter.title && frontMatter.title !== nav.title) {
      errors.push(`${relative}: front matter title "${frontMatter.title}" 与导航标题 "${nav.title}" 不一致`);
    }
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  // 文档可移植性：逐行扫描（代码块内的示例同样不应写死本机路径）
  lines.forEach((line, index) => {
    for (const rule of portabilityRules) {
      rule.re.lastIndex = 0;
      for (const match of line.matchAll(rule.re)) {
        errors.push(
          `${relative}: 第 ${index + 1} 行包含${rule.name} "${match[0]}"，请改用相对路径或占位符`,
        );
      }
    }
  });

  let inFence = false;
  let fenceLine = 0;
  let fenceChar = "";
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trimStart();
    const fence = trimmed.match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceLine = i + 1;
        fenceChar = fence[1][0];
      } else if (fence[1][0] === fenceChar) {
        inFence = false;
      }
    }
  }
  if (inFence) errors.push(`${relative}: 第 ${fenceLine} 行的代码围栏未闭合`);

  let inBodyFence = false;
  lines.forEach((line, index) => {
    const trimmed = line.trimStart();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inBodyFence = !inBodyFence;
      return;
    }
    if (inBodyFence) return;
    if (index === 0 && trimmed === "---") return;

    // 去掉行内代码，避免把代码示例中的括号误判为链接
    const withoutCode = line.replace(/`+[^`]*`+/g, "");
    const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    for (const match of withoutCode.matchAll(linkRe)) {
      const target = match[1].replace(/^<|>$/g, "");
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)) continue;
      const [pathPart] = target.split(/[?#]/, 1);
      if (!pathPart) continue;
      internalLinkCount += 1;
      if (pathPart.startsWith("/")) {
        const pageRelative = routeToPageRelative(pathPart);
        if (pageRelative && !pageSet.has(pageRelative)) {
          errors.push(`${relative}: 站内链接指向不存在的页面: ${target}`);
        }
        continue;
      }
      const resolved = path.resolve(path.dirname(file), pathPart);
      if (!fs.existsSync(resolved)) {
        errors.push(`${relative}: 相对链接指向不存在的文件: ${target}`);
      }
    }
  });

  // H1 与 front matter title 对齐
  if (frontMatter?.title) {
    const h1Match = text.match(/^#\s+(.+?)\s*$/m);
    if (!h1Match) {
      errors.push(`${relative}: 缺少 H1 标题`);
    } else {
      const h1 = h1Match[1].replace(/`/g, "");
      if (h1 !== frontMatter.title) {
        errors.push(`${relative}: H1 "${h1}" 与 front matter title "${frontMatter.title}" 不一致`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 4. 公共导出覆盖 API 文档
// ---------------------------------------------------------------------------
const apiPackages = [
  { name: "@maputnik/core", entry: "packages/core/src/index.ts", doc: "api/core.md" },
  { name: "@maputnik/cordis", entry: "packages/cordis/src/index.ts", doc: "api/cordis.md" },
  { name: "@maputnik/map", entry: "packages/map/src/index.ts", doc: "api/map.md" },
  { name: "@maputnik/vue-ui", entry: "packages/vue-ui/src/index.ts", doc: "api/vue-ui.md" },
];

function resolveRelativeModule(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mts`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

function parseExportList(list) {
  const names = [];
  for (const rawItem of list.split(",")) {
    let item = rawItem.trim().replace(/^type\s+/, "");
    if (!item) continue;
    const aliasParts = item.split(/\s+as\s+/);
    item = aliasParts[aliasParts.length - 1].trim();
    if (item && item !== "default") names.push(item);
  }
  return names;
}

/** 收集入口文件（含 `export *` 与 `export { ... } from`）的公共导出名。 */
function collectPublicExports(filePath, seen = new Set()) {
  const resolved = path.resolve(filePath);
  if (seen.has(resolved)) return new Set();
  seen.add(resolved);
  if (!/\.(?:ts|tsx|mts)$/.test(resolved)) return new Set();

  const source = fs.readFileSync(resolved, "utf8");
  const names = new Set();

  const declarationRe = /\bexport\s+(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z0-9_]+)/g;
  for (const match of source.matchAll(declarationRe)) names.add(match[1]);

  for (const match of source.matchAll(/\bexport\s+\*\s+as\s+([A-Za-z0-9_]+)\s+from\s+["']([^"']+)["']/g)) {
    names.add(match[1]);
  }

  for (const match of source.matchAll(/\bexport\s+\*\s+from\s+["']([^"']+)["']/g)) {
    const target = resolveRelativeModule(resolved, match[1]);
    if (!target) continue;
    for (const exported of collectPublicExports(target, seen)) names.add(exported);
  }

  for (const match of source.matchAll(/\bexport\s+(?:type\s+)?\{([\s\S]*?)\}\s*(?:from\s+["']([^"']+)["'])?\s*;?/g)) {
    for (const name of parseExportList(match[1])) names.add(name);
  }

  return names;
}

for (const apiPackage of apiPackages) {
  const entryFile = path.join(repoRoot, apiPackage.entry);
  const docRelative = apiPackage.doc;
  const docFile = pageByRelative.get(docRelative);
  if (!fs.existsSync(entryFile)) {
    errors.push(`${apiPackage.name}: 找不到包入口 ${apiPackage.entry}`);
    continue;
  }
  if (!docFile) {
    errors.push(`${apiPackage.name}: 找不到 API 文档 ${docRelative}`);
    continue;
  }
  const docText = fs.readFileSync(docFile, "utf8");
  const exports = [...collectPublicExports(entryFile)].sort();
  for (const name of exports) {
    const mentionRe = new RegExp(`(?<![A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`);
    if (!mentionRe.test(docText)) {
      errors.push(`${apiPackage.name}: 公共导出 "${name}" 未在 ${apiPackage.doc} 中说明`);
    } else {
      documentedExportCount += 1;
    }
  }
}

// ---------------------------------------------------------------------------
// 5. 搜索索引元数据与导航/页面同步
// ---------------------------------------------------------------------------
const searchSource = fs.readFileSync(searchIndexScript, "utf8");
const searchPages = [];
const searchPageRe = /^\s*\["([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)"\],\s*$/gm;
for (const match of searchSource.matchAll(searchPageRe)) {
  searchPages.push({ group: match[1], title: match[2], file: match[3], description: match[4] });
}

const searchByFile = new Map();
for (const entry of searchPages) {
  if (searchByFile.has(entry.file)) {
    errors.push(`generate-search-index.mjs 重复页面: ${entry.file}`);
  }
  searchByFile.set(entry.file, entry);
  if (!pageSet.has(entry.file)) {
    errors.push(`generate-search-index.mjs 指向不存在的页面: ${entry.file}`);
    continue;
  }
  if (!entry.description) {
    errors.push(`generate-search-index.mjs 页面缺少 description: ${entry.file}`);
  }
  const nav = navBySourcePath.get(`docs-site/src/pages/${entry.file}`);
  if (!nav) {
    errors.push(`generate-search-index.mjs 页面不在 navigation.ts 中: ${entry.file}`);
  } else if (nav.title !== entry.title) {
    errors.push(`generate-search-index.mjs 标题与导航不一致: ${entry.file} ("${entry.title}" vs "${nav.title}")`);
  }
}
for (const relative of pageSet) {
  if (!searchByFile.has(relative)) {
    errors.push(`generate-search-index.mjs 缺少页面元数据: ${relative}`);
  }
}

// ---------------------------------------------------------------------------
// 6. 跨平台（Windows / macOS / Linux）兼容性检查
// ---------------------------------------------------------------------------
const rootPackageFile = path.join(repoRoot, "package.json");
const docsPackageFile = path.join(siteRoot, "package.json");
const rootPackage = JSON.parse(fs.readFileSync(rootPackageFile, "utf8"));
const docsPackage = JSON.parse(fs.readFileSync(docsPackageFile, "utf8"));

if (docsPackage.type === "module") {
  errors.push("docs-site/package.json 不应设置 \"type\": \"module\"（Batfish 静态渲染脚本是 CommonJS）");
}
if (!docsPackage.engines?.node) {
  errors.push("docs-site/package.json 应声明 engines.node（与 Batfish 2.4.10 的 Node 版本要求一致）");
}

const posixOnlyPatterns = [
  {
    name: "POSIX 专用命令",
    re: /(?:^|[;&|]\s*)(?:rm|cp|mv|mkdir|rmdir|chmod|chown|ln|touch|cat|echo|ls|find|grep|sed|awk|xargs|pkill|kill|killall|lsof|ps|bash|sh|zsh|jq|make)\b/,
  },
  {
    name: "POSIX 环境变量或命令替换",
    re: /\$\(|\$\{|\$[A-Za-z_]/,
  },
  {
    name: "Unix 绝对路径",
    re: /(?:^|\s)\/[A-Za-z0-9._-]+/,
  },
];

const scriptEntries = [];
for (const [name, command] of Object.entries(rootPackage.scripts ?? {})) {
  if (
    name.startsWith("docs:")
    || name.startsWith("vue:")
    || name === "test-workspace"
    || name === "typecheck-workspace"
  ) {
    scriptEntries.push({ file: "package.json", name, command });
  }
}
for (const [name, command] of Object.entries(docsPackage.scripts ?? {})) {
  scriptEntries.push({ file: "docs-site/package.json", name, command });
}
for (const packageDir of ["packages", "apps"]) {
  const dir = path.join(repoRoot, packageDir);
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkgFile = path.join(dir, entry.name, "package.json");
    if (!fs.existsSync(pkgFile)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    const relativeFile = relativePosix(repoRoot, pkgFile);
    for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
      scriptEntries.push({ file: relativeFile, name, command });
    }
  }
}
for (const { file, name, command } of scriptEntries) {
  for (const pattern of posixOnlyPatterns) {
    if (pattern.re.test(command)) {
      errors.push(`${file} 的脚本 "${name}" 包含${pattern.name}，Windows 下可能无法执行: ${command}`);
    }
  }
}

const windowsRelative = relativePosixFor(
  path.win32,
  "C:\\repo\\maputnik",
  "C:\\repo\\maputnik\\docs-site\\src\\pages\\overview.md",
);
if (windowsRelative !== "docs-site/src/pages/overview.md") {
  errors.push(`Windows 路径归一化异常: ${windowsRelative}`);
}

const windowsJoined = path.win32.join(
  "C:\\repo\\maputnik\\docs-site\\src\\pages",
  "usage/editor.md",
);
if (!windowsJoined.endsWith("usage\\editor.md")) {
  errors.push(`Windows 路径拼接异常: ${windowsJoined}`);
}

// ---------------------------------------------------------------------------
// 输出结果
// ---------------------------------------------------------------------------
if (errors.length > 0) {
  console.error(`文档检查失败（${errors.length} 个问题）：`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `文档检查通过：${pageSet.size} 篇 Markdown、${navItems.length} 条导航、`
  + `${searchPages.length} 条搜索元数据、${internalLinkCount} 个站内链接、`
  + `${documentedExportCount} 个公共导出均有文档、可移植性检查通过、`
  + `跨平台脚本检查通过（${scriptEntries.length} 条脚本）。`,
);
