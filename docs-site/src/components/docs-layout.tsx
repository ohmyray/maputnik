import React, { useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet";
import type { BatfishLocation } from "../types";
import {
  getAdjacentNavItems,
  getCurrentNavItem,
  navigation,
  normalizePath,
} from "../navigation";
import {
  DOCS_BRANCH,
  GITHUB_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "../site-meta";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { copyTextToClipboard } from "../clipboard";

export interface DocHeading {
  level: number;
  text: string;
  slug: string;
}

export interface DocsLayoutProps {
  location?: BatfishLocation;
  title?: string;
  description?: string;
  headings?: DocHeading[];
  children?: React.ReactNode;
}

function ArrowIcon(props: { direction: "left" | "right" }) {
  const path = props.direction === "left" ? "M10.5 3.5 6 8l4.5 4.5" : "M5.5 3.5 10 8l-4.5 4.5";
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        d="M8 12.5V3.5M4 7.5l4-4 4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.6V8l2.3 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TableOfContents(props: { headings: DocHeading[]; activeSlug?: string }) {
  if (props.headings.length === 0) return null;
  return (
    <ul className="toc-list">
      {props.headings.map((heading) => {
        const isActive = heading.slug === props.activeSlug;
        return (
          <li key={heading.slug} className={`toc-item toc-item--level-${heading.level}`}>
            <a
              className={`toc-link${isActive ? " is-active" : ""}`}
              href={`#${heading.slug}`}
              aria-current={isActive ? "location" : undefined}
            >
              {heading.text}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function DocsLayout(props: DocsLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSlug, setActiveSlug] = useState("");
  const [readingProgress, setReadingProgress] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [readingMinutes, setReadingMinutes] = useState<number | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const sidebarCloseRef = useRef<HTMLButtonElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const currentNavItem = getCurrentNavItem(props.location);
  const adjacent = getAdjacentNavItems(props.location);
  const currentPath = normalizePath(props.location?.pathname);
  const title = props.title || currentNavItem?.title || SITE_NAME;
  const description = props.description || SITE_DESCRIPTION;
  const documentTitle = title === SITE_NAME ? title : `${title} | ${SITE_NAME}`;
  const tocHeadings = useMemo(
    () =>
      (props.headings || []).filter(
        (heading) =>
          (heading.level === 2 || heading.level === 3) &&
          heading.text.trim() !== "目录"
      ),
    [props.headings]
  );

  useEffect(() => {
    setSidebarOpen(false);
    const sidebar = sidebarRef.current;
    const activeLink = sidebar?.querySelector<HTMLElement>(".docs-nav-link.is-active");
    if (!sidebar || !activeLink || window.matchMedia("(max-width: 900px)").matches) return;
    const sidebarRect = sidebar.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    const margin = 16;
    if (linkRect.top < sidebarRect.top + margin) {
      sidebar.scrollTop -= sidebarRect.top + margin - linkRect.top;
    } else if (linkRect.bottom > sidebarRect.bottom - margin) {
      sidebar.scrollTop += linkRect.bottom - (sidebarRect.bottom - margin);
    }
  }, [currentPath]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      sidebarCloseRef.current?.focus({ preventScroll: true });
    }, 60);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSidebarOpen(false);
      menuToggleRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    let frame = 0;
    const updateReadingState = () => {
      frame = 0;
      const scrollTop = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const nextProgress = maxScroll > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 100))) : 0;
      setReadingProgress((previous) => (previous === nextProgress ? previous : nextProgress));
      setShowBackToTop(scrollTop > 480);
    };
    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateReadingState);
    };
    updateReadingState();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [currentPath]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;
    const text = article.innerText || article.textContent || "";
    const cjkCount = (text.match(/[\u3400-\u9fff]/g) || []).length;
    const latinWords = (text.replace(/[\u3400-\u9fff]/g, " ").match(/[A-Za-z0-9_]+/g) || []).length;
    const minutes = Math.max(1, Math.ceil(cjkCount / 400 + latinWords / 200));
    setReadingMinutes(minutes);
  }, [currentPath]);

  useEffect(() => {
    if (tocHeadings.length === 0) return;
    let frame = 0;
    const updateActiveHeading = () => {
      frame = 0;
      const threshold = 150;
      let current = tocHeadings[0].slug;
      for (const heading of tocHeadings) {
        const element = document.getElementById(heading.slug);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= threshold) {
          current = heading.slug;
        } else {
          break;
        }
      }
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (nearBottom) current = tocHeadings[tocHeadings.length - 1].slug;
      setActiveSlug((previous) => (previous === current ? previous : current));
    };
    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateActiveHeading);
    };
    updateActiveHeading();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [currentPath, tocHeadings]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;
    const cleanups: Array<() => void> = [];
    article.querySelectorAll("pre").forEach((pre) => {
      if (pre.querySelector(".code-copy-button")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "code-copy-button";
      button.textContent = "复制";
      button.setAttribute("aria-label", "复制代码");
      let resetTimer = 0;
      const handleCopy = async () => {
        const code = pre.querySelector("code");
        const text = code ? code.innerText || code.textContent || "" : pre.innerText || "";
        const copied = await copyTextToClipboard(text);
        button.textContent = copied ? "已复制" : "复制失败";
        button.classList.toggle("is-copied", copied);
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          button.textContent = "复制";
          button.classList.remove("is-copied");
        }, 1600);
      };
      button.addEventListener("click", handleCopy);
      pre.appendChild(button);
      cleanups.push(() => {
        window.clearTimeout(resetTimer);
        button.removeEventListener("click", handleCopy);
        button.remove();
      });
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [currentPath]);

  return (
    <React.Fragment>
      <Helmet>
        <html lang="zh-CN" />
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{documentTitle}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={documentTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta name="theme-color" content="#4f7cff" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </Helmet>

      <a className="skip-link" href="#main-content">
        跳到正文
      </a>

      <div className="reading-progress" aria-hidden="true">
        <span
          className="reading-progress-bar"
          style={{ transform: `scaleX(${readingProgress / 100})` }}
        />
      </div>
      <button
        type="button"
        className={`back-to-top${showBackToTop ? " is-visible" : ""}`}
        onClick={() => {
          const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        }}
        aria-label="回到顶部"
        title="回到顶部"
        tabIndex={showBackToTop ? 0 : -1}
      >
        <ArrowUpIcon />
      </button>

      <div className="site-shell">
        <SiteHeader location={props.location} />

        <div className="docs-layout container-wide">
          <button
            type="button"
            className={`sidebar-backdrop${sidebarOpen ? " is-open" : ""}`}
            aria-label="关闭导航"
            tabIndex={sidebarOpen ? 0 : -1}
            onClick={() => setSidebarOpen(false)}
          />

          <aside
            id="docs-sidebar"
            ref={sidebarRef}
            className={`docs-sidebar${sidebarOpen ? " is-open" : ""}`}
            aria-label="文档目录"
          >
            <div className="docs-sidebar-header">
              <span className="docs-sidebar-kicker">Maputnik 文档</span>
              <button
                type="button"
                ref={sidebarCloseRef}
                className="sidebar-close"
                onClick={() => {
                  setSidebarOpen(false);
                  menuToggleRef.current?.focus({ preventScroll: true });
                }}
                aria-label="关闭导航"
              >
                &times;
              </button>
            </div>

            <nav className="docs-sidebar-nav">
              {navigation.map((group) => (
                <div className="docs-nav-group" key={group.title}>
                  <div className="docs-nav-group-title">{group.title}</div>
                  <ul className="docs-nav-list">
                    {group.items.map((item) => {
                      const isActive = normalizePath(item.href) === currentPath;
                      return (
                        <li key={item.href}>
                          <a
                            className={`docs-nav-link${isActive ? " is-active" : ""}`}
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                          >
                            {item.title}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>

          <div className="docs-main-column">
            <div className="docs-mobile-bar">
              <button
                type="button"
                ref={menuToggleRef}
                className="menu-toggle"
                onClick={() => setSidebarOpen((open) => !open)}
                aria-expanded={sidebarOpen}
                aria-controls="docs-sidebar"
              >
                <span aria-hidden="true">{sidebarOpen ? "\u2715" : "\u2630"}</span>
                <span>目录</span>
              </button>
              <span className="docs-mobile-title">{title}</span>
            </div>

            <main id="main-content" className="docs-main">
              <div className="docs-article-column">
                <div className="docs-article-topbar">
                  <nav className="docs-breadcrumb" aria-label="面包屑">
                    <a href="/">首页</a>
                    <span aria-hidden="true">/</span>
                    <a href="/overview/">文档</a>
                    {currentNavItem?.groupTitle ? (
                      <>
                        <span aria-hidden="true">/</span>
                        <span>{currentNavItem.groupTitle}</span>
                      </>
                    ) : null}
                  </nav>
                  {readingMinutes ? (
                    <span className="reading-time" aria-label={`预计阅读时间约 ${readingMinutes} 分钟`}>
                      <ClockIcon />
                      约 {readingMinutes} 分钟
                    </span>
                  ) : null}
                </div>

                {tocHeadings.length > 0 ? (
                  <details className="toc-mobile">
                    <summary>本页目录</summary>
                    <TableOfContents headings={tocHeadings} activeSlug={activeSlug} />
                  </details>
                ) : null}

                <article className="markdown-content" ref={articleRef}>
                  {props.children}
                </article>

                {currentNavItem ? (
                  <div className="docs-article-meta">
                    <span>发现文档问题？</span>
                    <a
                      className="docs-edit-link"
                      href={`${GITHUB_URL}/edit/${DOCS_BRANCH}/${currentNavItem.sourcePath}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-batfish-no-hijack
                    >
                      在 GitHub 编辑本页
                    </a>
                  </div>
                ) : null}

                {adjacent.previous || adjacent.next ? (
                  <nav className="page-pagination" aria-label="上下页">
                    {adjacent.previous ? (
                      <a
                        className="page-pagination-link page-pagination-link--previous"
                        href={adjacent.previous.href}
                      >
                        <ArrowIcon direction="left" />
                        <span>
                          <span className="page-pagination-label">上一页</span>
                          <span className="page-pagination-title">{adjacent.previous.title}</span>
                        </span>
                      </a>
                    ) : (
                      <span />
                    )}
                    {adjacent.next ? (
                      <a
                        className="page-pagination-link page-pagination-link--next"
                        href={adjacent.next.href}
                      >
                        <span>
                          <span className="page-pagination-label">下一页</span>
                          <span className="page-pagination-title">{adjacent.next.title}</span>
                        </span>
                        <ArrowIcon direction="right" />
                      </a>
                    ) : null}
                  </nav>
                ) : null}
              </div>

              {tocHeadings.length > 0 ? (
                <aside className="docs-toc" aria-label="本页目录">
                  <div className="docs-toc-title">本页目录</div>
                  <TableOfContents headings={tocHeadings} activeSlug={activeSlug} />
                </aside>
              ) : null}
            </main>
          </div>
        </div>

        <SiteFooter />
      </div>
    </React.Fragment>
  );
}
