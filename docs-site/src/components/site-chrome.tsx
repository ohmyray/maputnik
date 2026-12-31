import React, { useEffect, useState } from "react";
import type { BatfishLocation } from "../types";
import { normalizePath } from "../navigation";
import {
  GITHUB_URL,
  SITE_NAME,
  THEME_STORAGE_KEY,
  UPSTREAM_URL,
} from "../site-meta";
import { DocsSearch } from "./search-dialog";

type Theme = "light" | "dark";

function getPreferredTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage can be unavailable in private browsing or embeds.
  }
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function MaputnikLogo(props: { size?: number }) {
  const size = props.size || 32;
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label="Maputnik 标志"
    >
      <defs>
        <linearGradient id="maputnik-mark-gradient" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4f7cff" />
          <stop offset="0.55" stopColor="#6f5bff" />
          <stop offset="1" stopColor="#f05a8a" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill="url(#maputnik-mark-gradient)" />
      <path d="M10 33.5 18.5 17l6.5 9 5-7 8 14.5-14-3.2-14 3.2Z" fill="rgba(255,255,255,0.92)" />
      <path d="M18.5 17 24 28.5l-6 4.4L18.5 17Zm11.5 2 7.5 13-8.5-4 1-9Z" fill="rgba(255,255,255,0.58)" />
      <circle cx="35" cy="13" r="4" fill="#ffffff" />
    </svg>
  );
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const initialTheme = getPreferredTheme();
    document.documentElement.dataset.theme = initialTheme;
    setTheme(initialTheme);
  }, []);

  const handleToggle = () => {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors; the theme still applies for this page view.
    }
  };

  const isDark = theme === "dark";
  const label = theme === null ? "切换主题" : isDark ? "切换到浅色模式" : "切换到深色模式";
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={handleToggle}
      aria-label={label}
      title={label}
    >
      {isDark ? (
        <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <circle cx="8" cy="8" r="3.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <path
            d="M13.3 10.2A5.7 5.7 0 0 1 5.8 2.7a5.8 5.8 0 1 0 7.5 7.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}

function GitHubIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.23.49-2.7-1.07-2.7-1.07-.36-.93-.89-1.18-.89-1.18-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
      />
    </svg>
  );
}

export function SiteHeader(props: { location?: BatfishLocation }) {
  const currentPath = normalizePath(props.location?.pathname);
  const isDocsActive =
    currentPath !== "/" &&
    !currentPath.startsWith("/design/") &&
    !currentPath.startsWith("/api/") &&
    !currentPath.startsWith("/404");
  const isDesignActive = currentPath.startsWith("/design/");
  const isApiActive = currentPath.startsWith("/api/");

  return (
    <header className="site-header">
      <div className="site-header-inner container-wide">
        <a className="site-brand" href="/" aria-label={`${SITE_NAME} 首页`}>
          <MaputnikLogo />
          <span className="site-brand-text">
            <span className="site-brand-name">Maputnik</span>
            <span className="site-brand-sub">Docs</span>
          </span>
        </a>

        <nav className="site-nav" aria-label="主导航">
          <a
            className={`site-nav-link${isDocsActive ? " is-active" : ""}`}
            href="/overview/"
            aria-current={isDocsActive ? "page" : undefined}
          >
            文档
          </a>
          <a
            className={`site-nav-link${isDesignActive ? " is-active" : ""}`}
            href="/design/architecture/"
            aria-current={isDesignActive ? "page" : undefined}
          >
            设计
          </a>
          <a
            className={`site-nav-link${isApiActive ? " is-active" : ""}`}
            href="/api/cordis/"
            aria-current={isApiActive ? "page" : undefined}
          >
            接口
          </a>
          <a
            className="site-nav-link site-nav-link--external"
            href={UPSTREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            MapLibre 原版
          </a>
        </nav>

        <div className="site-header-actions">
          <DocsSearch />
          <ThemeToggle />
          <a
            className="header-icon-link"
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub 仓库"
            title="GitHub 仓库"
          >
            <GitHubIcon />
          </a>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner container-wide">
        <div>
          <strong>{SITE_NAME}</strong>
          <span> · Maputnik Vue 3 + Cordis 版本工程文档</span>
        </div>
        <div className="site-footer-links">
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            ohmyray/maputnik
          </a>
          <a href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer">
            maplibre/maputnik
          </a>
          <a href="/maintenance/docs-site/">文档站维护</a>
        </div>
      </div>
    </footer>
  );
}
