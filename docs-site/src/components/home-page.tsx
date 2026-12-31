import React, { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet";
import type { BatfishLocation } from "../types";
import {
  DOCS_BRANCH,
  GITHUB_URL,
  MAPUTNIK_VERSION,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "../site-meta";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { openDocsSearch, useSearchShortcutLabel } from "../search-shortcut";
import { SearchIcon } from "./search-dialog";
import { copyTextToClipboard } from "../clipboard";

interface HomePageProps {
  location?: BatfishLocation;
}

const quickStartSnippet = `npm install
npm run vue:dev        # Vue + Cordis 编辑器 http://localhost:8890/
npm run test-workspace # 5 个 workspace 包的自动化测试
npm run typecheck-workspace
npm run vue:build`;

const docsCards = [
  {
    group: "使用指南",
    title: "编辑器与核心操作",
    description: "三栏布局、图层列表与属性面板、表达式/函数、过滤器、数据源、样式设置以及多引擎预览。",
    links: [
      ["快速开始", "/getting-started/"],
      ["编辑器界面与操作", "/usage/editor/"],
      ["图层、属性与数据源", "/usage/editing/"],
      ["渲染器与引擎版本", "/usage/engines/"],
    ],
  },
  {
    group: "设计文档",
    title: "架构与分层设计",
    description: "从框架无关 core、Cordis 服务、地图服务到 Vue UI 与插件扩展点，理解一次编辑如何驱动地图预览。",
    links: [
      ["总体架构与分层", "/design/architecture/"],
      ["Cordis 服务层设计", "/design/cordis-layer/"],
      ["地图服务层设计", "/design/map-layer/"],
      ["UI 组件与插件化设计", "/design/ui-layer/"],
    ],
  },
  {
    group: "接口参考",
    title: "稳定接口与契约",
    description: "按 workspace 包整理公共导出、方法签名、事件载荷、配置项以及 React 对齐的 data-wd-key DOM 契约。",
    links: [
      ["@maputnik/core", "/api/core/"],
      ["@maputnik/cordis", "/api/cordis/"],
      ["@maputnik/map", "/api/map/"],
      ["DOM 契约与 data-wd-key", "/api/dom-contracts/"],
    ],
  },
  {
    group: "维护指南",
    title: "开发、测试与发布",
    description: "本地命令、单测/类型检查/构建、无头浏览器回归、提交推送流程、扩展开发，以及基于 @israyyo/batfish 的文档站维护。",
    links: [
      ["开发环境与仓库结构", "/maintenance/development/"],
      ["扩展开发指南", "/maintenance/extending/"],
      ["测试与浏览器回归", "/maintenance/testing/"],
      ["提交、发布与推送", "/maintenance/release/"],
      ["文档站维护", "/maintenance/docs-site/"],
    ],
  },
];

const highlights = [
  {
    title: "分层单向依赖",
    body: "core 不依赖任何框架；cordis 封装状态与事件；map 隔离地图引擎；vue-ui 只做渲染与交互；vue-app 负责装配。",
    href: "/design/architecture/",
    glyph: "◇",
  },
  {
    title: "Cordis 插件化",
    body: "ctx.style / ctx.spec / ctx.map / ctx.ui 四个服务贯穿编辑器，面板、工具栏、扩展分组与表达式预设全部可插拔。",
    href: "/design/cordis-layer/",
    glyph: "⌘",
  },
  {
    title: "多引擎地图预览",
    body: "统一 MapService 封装 MapLibre GL、Mapbox GL JS v3、1.13 / 1.13-webgl2 本地 fork 与 OpenLayers，并支持 PMTiles。",
    href: "/usage/engines/",
    glyph: "◎",
  },
  {
    title: "与 React 原版对齐",
    body: "功能颗粒度、交互、data-wd-key、无障碍属性与自动化测试逐项对齐，浏览器回归脚本可复用。",
    href: "/design/testing/",
    glyph: "✓",
  },
];

const readingPaths = [
  {
    role: "第一次使用",
    steps: [
      ["快速开始", "/getting-started/"],
      ["编辑器界面与操作", "/usage/editor/"],
      ["打开、导出与快捷键", "/usage/import-export-shortcuts/"],
    ],
  },
  {
    role: "参与开发",
    steps: [
      ["总体架构与分层", "/design/architecture/"],
      ["Cordis 服务层设计", "/design/cordis-layer/"],
      ["开发环境与仓库结构", "/maintenance/development/"],
      ["扩展开发指南", "/maintenance/extending/"],
      ["测试与浏览器回归", "/maintenance/testing/"],
    ],
  },
  {
    role: "集成与扩展",
    steps: [
      ["扩展开发指南", "/maintenance/extending/"],
      ["@maputnik/cordis", "/api/cordis/"],
      ["@maputnik/map", "/api/map/"],
      ["@maputnik/vue-ui", "/api/vue-ui/"],
      ["UI 组件与插件化设计", "/design/ui-layer/"],
    ],
  },
];

export default function HomePage(props: HomePageProps) {
  const shortcutLabel = useSearchShortcutLabel();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyResetTimer = useRef(0);

  useEffect(() => {
    return () => window.clearTimeout(copyResetTimer.current);
  }, []);

  const handleCopyQuickStart = async () => {
    const copied = await copyTextToClipboard(quickStartSnippet);
    setCopyState(copied ? "copied" : "failed");
    window.clearTimeout(copyResetTimer.current);
    copyResetTimer.current = window.setTimeout(() => setCopyState("idle"), 1800);
  };
  return (
    <React.Fragment>
      <Helmet>
        <html lang="zh-CN" />
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${SITE_NAME} · Maputnik Vue + Cordis 工程文档`}</title>
        <meta name="description" content={SITE_DESCRIPTION} />
        <meta property="og:title" content={`${SITE_NAME} · Maputnik Vue + Cordis 工程文档`} />
        <meta property="og:description" content={SITE_DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta name="theme-color" content="#4f7cff" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </Helmet>

      <a className="skip-link" href="#main-content">
        跳到正文
      </a>

      <div className="site-shell home-shell">
        <SiteHeader location={props.location} />

        <main id="main-content">
          <section className="hero">
            <div className="hero-glow hero-glow--one" aria-hidden="true" />
            <div className="hero-glow hero-glow--two" aria-hidden="true" />
            <div className="container-wide hero-grid">
              <div className="hero-copy">
                <div className="eyebrow">
                  <span className="eyebrow-dot" aria-hidden="true" />
                  {MAPUTNIK_VERSION} · 使用 @israyyo/batfish 构建
                </div>
                <h1>
                  Maputnik
                  <br />
                  <span className="text-gradient">Vue + Cordis 文档</span>
                </h1>
                <p className="hero-lead">
                  Maputnik 的 Vue 3 重写版把样式逻辑拆入框架无关的 <code>@maputnik/core</code>，用 Cordis
                  服务统一状态、事件与地图能力。本站在这里沉淀<strong>使用方式</strong>、
                  <strong>设计文档</strong>、<strong>接口参考</strong>与<strong>代码维护指南</strong>。
                </p>
                <div className="hero-actions">
                  <a className="button button--primary" href="/overview/">
                    开始阅读 <span aria-hidden="true">→</span>
                  </a>
                  <a className="button button--secondary" href="/design/architecture/">
                    查看架构设计
                  </a>
                  <a className="button button--ghost" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
                    浏览源码
                  </a>
                </div>
                <button
                  type="button"
                  className="hero-search"
                  onClick={openDocsSearch}
                  aria-label="打开站内搜索"
                  aria-haspopup="dialog"
                >
                  <SearchIcon />
                  <span>搜索文档、接口、命令…</span>
                  <kbd>{shortcutLabel}</kbd>
                </button>
              </div>

              <div className="hero-visual">
                <div className="code-window">
                  <div className="code-window-bar">
                    <span className="code-window-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span className="code-window-title">快速开始</span>
                    <button
                      type="button"
                      className={`code-window-copy${copyState === "copied" ? " is-copied" : ""}`}
                      onClick={handleCopyQuickStart}
                      aria-label="复制快速开始命令"
                    >
                      {copyState === "copied" ? "已复制" : copyState === "failed" ? "复制失败" : "复制"}
                    </button>
                  </div>
                  <pre tabIndex={0} aria-label="快速开始命令">
                    <code>{quickStartSnippet}</code>
                  </pre>
                </div>
                <div className="hero-badges" aria-label="技术栈">
                  <span>Vue 3</span>
                  <span>Cordis</span>
                  <span>TypeScript</span>
                  <span>MapLibre GL</span>
                  <span>Mapbox GL JS</span>
                  <span>OpenLayers</span>
                </div>
              </div>
            </div>
          </section>

          <section className="container-wide stats-strip" aria-label="核心特性">
            {highlights.map((item) => (
              <a className="highlight-card" href={item.href} key={item.title}>
                <span className="highlight-glyph" aria-hidden="true">
                  {item.glyph}
                </span>
                <div>
                  <h2>{item.title}</h2>
                  <p>{item.body}</p>
                </div>
              </a>
            ))}
          </section>

          <section className="container-wide docs-cards-section">
            <div className="section-heading">
              <span className="section-kicker">Documentation</span>
              <h2>按目标浏览文档</h2>
              <p>从使用、设计、接口到维护四个维度组织，所有页面源码即 Markdown，由 Batfish 预渲染为静态 HTML。</p>
            </div>
            <div className="docs-card-grid">
              {docsCards.map((card) => (
                <div className="docs-card" key={card.group}>
                  <div className="docs-card-group">{card.group}</div>
                  <h3>{card.title}</h3>
                  <p>{card.description}</p>
                  <ul>
                    {card.links.map(([title, href]) => (
                      <li key={href}>
                        <a href={href}>
                          {title} <span aria-hidden="true">→</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="container-wide reading-paths-section">
            <div className="section-heading">
              <span className="section-kicker">Reading paths</span>
              <h2>推荐阅读路径</h2>
            </div>
            <div className="reading-path-grid">
              {readingPaths.map((path) => (
                <div className="reading-path-card" key={path.role}>
                  <h3>{path.role}</h3>
                  <ol className="reading-path-steps">
                    {path.steps.map(([title, href], index) => (
                      <li key={href}>
                        <a href={href}>
                          <span className="reading-path-index" aria-hidden="true">
                            {index + 1}
                          </span>
                          <span>{title}</span>
                          <span className="reading-path-arrow" aria-hidden="true">
                            →
                          </span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </section>

          <section className="container-wide home-cta-section">
            <div className="home-cta">
              <div>
                <h2>本地预览与构建文档站</h2>
                <p>
                  docs-site 是独立的 npm 包，使用 <code>@israyyo/batfish</code> 2.4.10。在{" "}
                  <code>docs-site</code> 目录安装依赖后即可启动或输出静态站点。
                </p>
              </div>
              <div className="home-cta-actions">
                <a className="button button--primary" href="/maintenance/docs-site/">
                  文档站维护说明
                </a>
                <a
                  className="button button--secondary"
                  href={`${GITHUB_URL}/tree/${DOCS_BRANCH}/docs-site`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  查看 docs-site 源码
                </a>
              </div>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </React.Fragment>
  );
}
