import React from "react";
import { Helmet } from "react-helmet";
import type { BatfishLocation } from "../types";
import { SiteFooter, SiteHeader } from "./site-chrome";

export default function NotFoundPage(props: { location?: BatfishLocation }) {
  return (
    <React.Fragment>
      <Helmet>
        <html lang="zh-CN" />
        <title>页面未找到 | Maputnik Docs</title>
        <meta name="robots" content="noindex" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </Helmet>
      <div className="site-shell">
        <SiteHeader location={props.location} />
        <main id="main-content" className="not-found container-wide">
          <div className="not-found-code">404</div>
          <h1>页面未找到</h1>
          <p>你访问的文档可能已移动或重命名。可以从文档概览重新开始。</p>
          <div className="hero-actions">
            <a className="button button--primary" href="/">返回首页</a>
            <a className="button button--secondary" href="/overview/">文档概览</a>
          </div>
          <div className="not-found-quick">
            <span className="not-found-quick-label">常用入口</span>
            <div className="not-found-links">
              <a href="/getting-started/">快速开始 <span aria-hidden="true">→</span></a>
              <a href="/design/architecture/">设计文档 <span aria-hidden="true">→</span></a>
              <a href="/api/cordis/">接口参考 <span aria-hidden="true">→</span></a>
              <a href="/maintenance/docs-site/">文档站维护 <span aria-hidden="true">→</span></a>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    </React.Fragment>
  );
}
