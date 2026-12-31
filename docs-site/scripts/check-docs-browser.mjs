#!/usr/bin/env node
/**
 * 文档站浏览器回归脚本（可选，需要本机已运行文档站服务）：
 * 1. 先执行 `npm run docs:build && npm run docs:serve`（或 `npm run docs:serve` 使用已有 dist）；
 * 2. 再在仓库根目录运行 `npm run docs:smoke`；
 * 3. 可通过 DOCS_BASE_URL 指定站点地址（默认 http://localhost:8895）；
 * 4. 若 Playwright 自带浏览器不可用，可设置 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH；
 *    自动回退同时支持 macOS、Linux 与 Windows（%LOCALAPPDATA%\ms-playwright）。
 *
 * 检查项：首页与主题持久化、首页快捷命令复制与阅读路径步骤、搜索弹窗键盘流程、
 * 搜索空状态与结果计数、搜索结果章节锚点跳转、导航覆盖的全部文档路由、
 * 搜索索引章节锚点与 DOM ID 对应、TOC/复制按钮/上下页、阅读进度/预计时长/回到顶部、
 * 404 常用入口、移动端侧栏（锁滚动与 Escape 关闭）与横向溢出、控制台错误。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const navigationFile = path.join(siteRoot, "src", "navigation.ts");
const base = (process.env.DOCS_BASE_URL || "http://localhost:8895").replace(/\/+$/, "");

const navigationSource = fs.readFileSync(navigationFile, "utf8");
const navHrefs = [...navigationSource.matchAll(
  /title:\s*"([^"]+)",\s*href:\s*"([^"]+)",\s*sourcePath:\s*"([^"]+)"/g,
)].map((match) => match[2]);

let serverReachable = false;
try {
  const probe = await fetch(`${base}/overview/`);
  serverReachable = probe.ok || probe.status === 404;
} catch {
  serverReachable = false;
}
if (!serverReachable) {
  console.error(`无法连接文档站 ${base}。请先运行 \`npm run docs:serve\`（生产构建预览，端口 8895）后重试。`);
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("未找到 playwright。请先在仓库根目录执行 `npm install`。");
  process.exit(2);
}

function normalizeEnvPath(value) {
  if (!value) return "";
  const trimmed = value.trim().replace(/^"(.*)"$/, "$1");
  return trimmed ? path.resolve(trimmed) : "";
}

function playwrightCacheRoots() {
  const configured = normalizeEnvPath(process.env.PLAYWRIGHT_BROWSERS_PATH);
  if (configured) return [configured];
  if (process.platform === "darwin") {
    return [path.join(os.homedir(), "Library", "Caches", "ms-playwright")];
  }
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return [path.join(localAppData, "ms-playwright")];
  }
  return [path.join(os.homedir(), ".cache", "ms-playwright")];
}

function cachedBrowserVersion(file) {
  const match = file.match(/(?:chromium_headless_shell|chromium|chrome)-(\d+)/i);
  return match ? Number(match[1]) : 0;
}

/** 在 Playwright 缓存目录中查找已下载的浏览器，兼容未安装当前版本或仅在 Windows 安装 chrome.exe 的情况。 */
function findCachedBrowsers() {
  const found = [];
  const visit = (dir, depth) => {
    if (depth > 5) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full, depth + 1);
      } else if (/^(?:chrome-headless-shell|chrome|Chromium)(?:\.exe)?$/i.test(entry.name)) {
        found.push(full);
      }
    }
  };
  for (const root of playwrightCacheRoots()) visit(root, 0);
  return found
    .map((file) => ({
      file,
      kind: /^chrome-headless-shell(?:\.exe)?$/i.test(path.basename(file)) ? 0 : 1,
      version: cachedBrowserVersion(file),
    }))
    .sort((a, b) => a.kind - b.kind || b.version - a.version)
    .map((entry) => entry.file);
}

async function launchBrowser() {
  const explicitPath = normalizeEnvPath(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  if (explicitPath) return chromium.launch({ executablePath: explicitPath });

  try {
    return await chromium.launch();
  } catch (defaultError) {
    let lastError = defaultError;
    for (const executablePath of findCachedBrowsers()) {
      try {
        return await chromium.launch({ executablePath });
      } catch (launchError) {
        lastError = launchError;
      }
    }
    console.error("无法启动 Chromium。可执行 `npx playwright install chromium`，或设置 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH 后重试。");
    throw lastError;
  }
}

const issues = [];
let checks = 0;
const ok = (condition, message) => {
  checks += 1;
  if (!condition) issues.push(message);
};

const searchIndexResponse = await fetch(`${base}/search-index.json`);
ok(searchIndexResponse.ok, "search-index.json served");
const searchIndex = searchIndexResponse.ok ? await searchIndexResponse.json() : { documents: [] };
const expectedAnchorsByUrl = new Map(
  (searchIndex.documents ?? []).map((document) => [
    document.url,
    (document.sections ?? []).map((section) => section.anchor).filter(Boolean),
  ]),
);
ok(
  expectedAnchorsByUrl.size === navHrefs.length,
  `search-index covers all navigation pages (${expectedAnchorsByUrl.size} vs ${navHrefs.length})`,
);

const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));

// ---------- 首页 ----------
let response = await page.goto(`${base}/`, { waitUntil: "networkidle" });
ok(response.status() === 200, "home status 200");
ok((await page.title()).includes("Maputnik"), "home title has Maputnik");
ok((await page.locator("h1").count()) >= 1, "home has h1");
const homeDocLinks = await page.locator(".docs-card a").count();
ok(homeDocLinks >= 16, `home docs card links >=16 (got ${homeDocLinks})`);
ok((await page.locator(".site-nav .site-nav-link").count()) >= 3, "home top nav links");
ok((await page.locator(".theme-toggle").count()) === 1, "theme toggle exists");
ok((await page.locator(".theme-toggle svg").count()) === 1, "theme toggle uses an icon");
ok((await page.locator(".theme-toggle-label").count()) === 0, "theme toggle is icon-only");
ok((await page.locator(".reading-path-steps").count()) === 3, "home reading paths use step lists");
ok((await page.locator(".reading-path-index").count()) >= 13, "reading path steps have index badges");
ok((await page.locator(".reading-path-steps a").first().textContent() || "").trim().startsWith("1"), "reading path starts at step 1");
await page.locator(".code-window-copy").click();
await page.waitForFunction(
  () => (document.querySelector(".code-window-copy")?.textContent || "").trim() !== "复制",
  null,
  { timeout: 2000 },
).catch(() => {});
const quickCopyLabel = (await page.locator(".code-window-copy").textContent() || "").trim();
ok(quickCopyLabel === "已复制" || quickCopyLabel === "复制失败", `hero quick-start copy feedback (${quickCopyLabel})`);
ok((await page.locator(".code-window pre").getAttribute("tabindex")) === "0", "hero code block is keyboard focusable");
const expectedShortcutLabel = await page.evaluate(() =>
  /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform || ""} ${navigator.userAgent || ""}`) ? "⌘K" : "Ctrl K"
);
await page.waitForTimeout(100);
const headerShortcutLabel = (await page.locator(".search-trigger kbd").first().textContent() || "").trim();
const heroShortcutLabel = (await page.locator(".hero-search kbd").first().textContent() || "").trim();
ok(headerShortcutLabel === expectedShortcutLabel, `header search shortcut hint matches platform (${headerShortcutLabel})`);
ok(heroShortcutLabel === expectedShortcutLabel, `hero search shortcut hint matches platform (${heroShortcutLabel})`);

// 主题切换与 localStorage 持久化
const initialTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
await page.locator(".theme-toggle").click();
const toggledTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
ok(initialTheme !== toggledTheme, `theme toggles (${initialTheme} -> ${toggledTheme})`);
const storedTheme = await page.evaluate(() => localStorage.getItem("maputnik-docs-theme"));
ok(storedTheme === toggledTheme, "theme persisted in localStorage");
await page.reload({ waitUntil: "networkidle" });
ok(
  (await page.evaluate(() => document.documentElement.getAttribute("data-theme"))) === toggledTheme,
  "theme persists after reload",
);

// 搜索弹窗：点击打开、输入、高亮、方向键、Enter 跳转
await page.locator(".hero-search").click();
await page.waitForSelector(".search-dialog");
await page.waitForTimeout(80);
ok(await page.locator(".search-input").evaluate((el) => el === document.activeElement), "search input focused on open");
await page.keyboard.type("Cordis");
await page.waitForSelector(".search-result");
const resultCount = await page.locator(".search-result").count();
ok(resultCount > 0, "search results for Cordis");
ok((await page.locator(".search-result mark").count()) > 0, "search highlight mark");
ok(((await page.locator(".search-count").textContent()) || "").includes("找到"), "search footer shows result count");
ok(((await page.locator(".search-input").getAttribute("aria-activedescendant")) || "").startsWith("docs-search-option-"), "search input tracks active option");
ok(
  await page.locator(".search-result").first().evaluate((el) => getComputedStyle(el).display !== "none"),
  "result visible",
);
const firstResultHref = await page.locator(".search-result").first().getAttribute("href");
ok(!!firstResultHref && firstResultHref.startsWith("/"), "result has href");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowUp");
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
ok(
  page.url().includes(firstResultHref.replace(/\/$/, "")),
  `Enter navigates to result (${page.url()} vs ${firstResultHref})`,
);
ok((await page.locator(".search-dialog").count()) === 0, "dialog closed after navigation");

// 平台快捷键（macOS ⌘K / Windows、Linux Ctrl+K）打开，Escape 关闭
const platformShortcut = process.platform === "darwin" ? "Meta+k" : "Control+k";
await page.keyboard.press(platformShortcut);
await page.waitForSelector(".search-dialog");
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
ok((await page.locator(".search-dialog").count()) === 0, "Escape closes search");

// 搜索结果：带章节锚点的结果可定位到目标标题
await page.goto(`${base}/`, { waitUntil: "networkidle" });
await page.locator(".hero-search").click();
await page.waitForSelector(".search-dialog .search-input");
await page.waitForFunction(() => document.activeElement === document.querySelector(".search-dialog .search-input"));
await page.keyboard.type("zzzz-no-such-doc-zzzz");
await page.waitForSelector(".search-state--empty");
ok((await page.locator(".search-empty-action").count()) === 1, "search empty state shows clear action");
ok(((await page.locator(".search-count").textContent()) || "").includes("找到 0 条结果"), "search count shows zero results");
await page.locator(".search-empty-action").click();
await page.waitForFunction(() => document.querySelector(".search-dialog .search-input")?.value === "");
ok(await page.locator(".search-input").evaluate((el) => el === document.activeElement), "clearing search refocuses input");
await page.keyboard.type("样式校验与 dirtyStyle");
await page.waitForFunction(
  () => document.querySelector(".search-dialog .search-input")?.value === "样式校验与 dirtyStyle"
);
await page.waitForFunction(
  () => document.querySelector(".search-result")?.getAttribute("href")?.includes("#"),
  null,
  { timeout: 2000 },
).catch(() => {});
const sectionResultHref = await page.locator(".search-result").first().getAttribute("href");
ok(!!sectionResultHref && sectionResultHref.includes("#"), `section search result has anchor (${sectionResultHref})`);
ok(((await page.locator(".search-input").getAttribute("aria-activedescendant")) || "") === "docs-search-option-0", "active option id matches first search result");
await page.locator(".search-result").first().click();
await page.waitForTimeout(500);
const landedUrl = new URL(page.url());
const expectedSectionUrl = new URL(sectionResultHref, base);
ok(
  landedUrl.pathname === expectedSectionUrl.pathname
    && decodeURIComponent(landedUrl.hash) === decodeURIComponent(expectedSectionUrl.hash),
  `section search result navigates to anchor (${page.url()} vs ${sectionResultHref})`,
);
const sectionAnchorId = decodeURIComponent((sectionResultHref || "").split("#")[1] || "");
ok(
  sectionAnchorId.length > 0 && (await page.locator(`article.markdown-content [id="${sectionAnchorId}"]`).count()) === 1,
  `search target anchor exists (#${sectionAnchorId})`,
);

// ---------- 全部文档路由（从导航解析） ----------
await page.goto(`${base}/overview/`, { waitUntil: "networkidle" });
const routeHrefs = await page
  .locator(".docs-sidebar-nav a")
  .evaluateAll((elements) => elements.map((element) => element.getAttribute("href")));
ok(
  JSON.stringify(routeHrefs) === JSON.stringify(navHrefs),
  `sidebar links match navigation.ts (${routeHrefs.length} vs ${navHrefs.length})`,
);
for (const href of routeHrefs) {
  const routeResponse = await page.goto(`${base}${href}`, { waitUntil: "domcontentloaded" });
  ok(routeResponse.status() === 200, `${href} status 200`);
  const h1 = await page.locator("article.markdown-content h1").first().textContent().catch(() => "");
  ok(!!h1 && h1.trim().length > 0, `${href} renders article h1`);
  const activeHref = await page
    .locator(".docs-sidebar-nav a.is-active")
    .getAttribute("href")
    .catch(() => null);
  ok(activeHref === href, `${href} sidebar active`);

  const expectedAnchors = expectedAnchorsByUrl.get(href);
  if (expectedAnchors) {
    const renderedIds = await page.evaluate(() =>
      Array.from(document.querySelectorAll("article.markdown-content [id]")).map((element) => element.id),
    );
    const renderedIdSet = new Set(renderedIds);
    const missingAnchors = expectedAnchors.filter((anchor) => !renderedIdSet.has(anchor));
    ok(
      missingAnchors.length === 0,
      `${href} search anchors resolve (${missingAnchors.slice(0, 3).join(", ")})`,
    );
  }
}

// ---------- 文档页细节：api/cordis ----------
await page.goto(`${base}/api/cordis/`, { waitUntil: "networkidle" });
ok((await page.locator("article.markdown-content h2").count()) >= 5, "cordis doc has h2 sections");
ok((await page.locator(".docs-toc .toc-link").count()) >= 5, "right TOC has links");
ok((await page.locator("article.markdown-content .heading-anchor").count()) >= 5, "heading anchors render");
ok((await page.locator(".code-copy-button").count()) >= 1, "code copy button injected");
ok((await page.locator(".reading-time").count()) === 1, "article shows estimated reading time");
ok(((await page.locator(".reading-time").textContent()) || "").includes("分钟"), "reading time includes minutes");
ok((await page.locator(".reading-progress").count()) === 1, "article shows reading progress bar");
const initialProgressTransform = await page.locator(".reading-progress-bar").evaluate((el) => el.style.transform);
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(350);
const finalProgressTransform = await page.locator(".reading-progress-bar").evaluate((el) => el.style.transform);
ok(initialProgressTransform !== finalProgressTransform, `reading progress advances on scroll (${initialProgressTransform} -> ${finalProgressTransform})`);
ok(await page.locator(".back-to-top").evaluate((el) => el.classList.contains("is-visible") && getComputedStyle(el).visibility === "visible"), "back-to-top appears after scrolling");
await page.locator(".back-to-top").click();
await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 2500 }).catch(() => {});
ok((await page.evaluate(() => window.scrollY)) < 5, "back-to-top scrolls to top");
const editHref = await page.locator(".docs-edit-link").getAttribute("href");
ok(
  editHref.includes("/edit/feat/vue-cordis-workspace/docs-site/src/pages/api/cordis.md"),
  "edit link points to branch source",
);
ok(
  (await page.locator(".page-pagination-link--previous").count()) === 1
    && (await page.locator(".page-pagination-link--next").count()) === 1,
  "prev and next links",
);
ok((await page.locator("article.markdown-content table").count()) >= 3, "tables rendered");
const codeLength = await page
  .locator(".code-copy-button")
  .first()
  .evaluate((button) => button.closest("pre")?.querySelector("code")?.textContent.length || 0);
ok(codeLength > 10, "code block has content");
await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
await page.locator(".code-copy-button").first().click();
await page.waitForTimeout(150);
const copyLabel = await page.locator(".code-copy-button").first().textContent();
ok(
  copyLabel === "已复制" || copyLabel === "复制失败" || copyLabel === "复制",
  "copy button gives feedback",
);
await page.goto(`${base}/maintenance/development/`, { waitUntil: "networkidle" });
await page.locator('article.markdown-content a[href="/design/testing/"]').first().click();
await page.waitForTimeout(400);
ok(page.url().endsWith("/design/testing/"), "internal docs link navigates");

// 外链在新窗口打开
await page.goto(`${base}/api/vue-ui/`, { waitUntil: "networkidle" });
const externalCount = await page.locator('article.markdown-content a[href^="http"]').count();
if (externalCount > 0) {
  ok(
    (await page.locator('article.markdown-content a[href^="http"]').first().getAttribute("target")) === "_blank",
    "external link target blank",
  );
  ok(
    (await page.locator('article.markdown-content a[href^="http"]').first().getAttribute("rel"))?.includes("noopener"),
    "external link rel noopener",
  );
}

// ---------- 404 ----------
response = await page.goto(`${base}/404.html`, { waitUntil: "networkidle" });
ok(response.status() === 200, "404.html serves");
ok((await page.locator(".not-found-code").count()) === 1, "404 content rendered");
ok((await page.locator("h1").textContent()).includes("页面未找到"), "404 heading");
ok((await page.locator(".not-found-links a").count()) >= 4, "404 shows quick entry links");
ok((await page.locator(".site-nav-link.is-active").count()) === 0, "404 does not highlight a top nav item");
const missingResponse = await context.request.get(`${base}/this-does-not-exist/`);
ok(missingResponse.status() === 404, "unknown route returns 404 status");

// ---------- 移动端视口 ----------
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/design/architecture/`, { waitUntil: "networkidle" });
ok(
  await page.locator(".site-nav").evaluate((el) => getComputedStyle(el).display === "none"),
  "mobile hides top site nav",
);
ok(
  !(await page.locator(".docs-sidebar").evaluate((el) => el.classList.contains("is-open"))),
  "mobile sidebar closed by default",
);
ok(
  await page.locator(".docs-sidebar").evaluate((el) => getComputedStyle(el).visibility === "hidden"),
  "closed mobile sidebar is hidden from focus",
);
await page.locator(".menu-toggle").click();
await page.waitForTimeout(300);
ok(
  await page.locator(".docs-sidebar").evaluate((el) => el.classList.contains("is-open")),
  "mobile menu opens sidebar",
);
const sidebarBox = await page.locator(".docs-sidebar").boundingBox();
ok(sidebarBox && sidebarBox.x >= -1 && sidebarBox.width > 150, "mobile sidebar visible");
ok(await page.evaluate(() => document.body.style.overflow === "hidden"), "mobile sidebar locks body scroll");
await page.keyboard.press("Escape");
await page.waitForTimeout(250);
ok(
  !(await page.locator(".docs-sidebar").evaluate((el) => el.classList.contains("is-open"))),
  "Escape closes mobile sidebar",
);
ok(await page.locator(".menu-toggle").evaluate((el) => el === document.activeElement), "mobile sidebar focus returns to toggle");
await page.locator(".menu-toggle").click();
await page.waitForTimeout(250);
ok(
  await page.locator(".docs-sidebar").evaluate((el) => el.classList.contains("is-open")),
  "mobile menu reopens sidebar",
);
await page.locator(".sidebar-close").click();
await page.waitForTimeout(250);
ok(
  !(await page.locator(".docs-sidebar").evaluate((el) => el.classList.contains("is-open"))),
  "mobile sidebar closes",
);
ok((await page.locator(".toc-mobile").count()) === 1, "mobile toc details exists");
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
ok(mobileOverflow <= 1, `mobile no horizontal overflow (${mobileOverflow}px)`);

// 桌面端关键页面横向溢出
await page.setViewportSize({ width: 1440, height: 900 });
for (const href of ["/", "/overview/", "/api/cordis/", "/maintenance/extending/", "/maintenance/troubleshooting/"]) {
  await page.goto(`${base}${href}`, { waitUntil: "networkidle" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 1, `desktop ${href} no horizontal overflow (${overflow}px)`);
}

const realConsoleErrors = consoleErrors.filter((error) => !error.includes("status of 404"));
ok(
  realConsoleErrors.length === 0,
  `console errors: ${realConsoleErrors.slice(0, 5).join(" | ")}`,
);

console.log(`checks=${checks} issues=${issues.length}`);
if (issues.length > 0) console.log(issues.join("\n"));
await browser.close();
process.exit(issues.length > 0 ? 1 : 0);