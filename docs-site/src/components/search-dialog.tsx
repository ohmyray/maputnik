import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  highlightText,
  searchDocuments,
  tokenizeSearchQuery,
  type SearchDocument,
  type SearchIndex,
} from "../search";

let cachedDocuments: SearchDocument[] | null = null;
let pendingRequest: Promise<SearchDocument[]> | null = null;

function loadSearchDocuments(): Promise<SearchDocument[]> {
  if (cachedDocuments) return Promise.resolve(cachedDocuments);
  if (pendingRequest) return pendingRequest;
  pendingRequest = fetch("/search-index.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load search index (${response.status})`);
      return response.json() as Promise<SearchIndex>;
    })
    .then((index) => {
      const documents = Array.isArray(index.documents) ? index.documents : [];
      cachedDocuments = documents;
      pendingRequest = null;
      return documents;
    })
    .catch((error) => {
      pendingRequest = null;
      throw error;
    });
  return pendingRequest;
}

export function SearchIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m10.6 10.6 3.2 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Highlighted(props: { text: string; tokens: string[] }) {
  return (
    <>
      {highlightText(props.text, props.tokens).map((part, index) =>
        part.match ? (
          <mark key={index}>{part.text}</mark>
        ) : (
          <React.Fragment key={index}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function openDocsSearch() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("maputnik-docs:open-search"));
  }
}

export function DocsSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [documents, setDocuments] = useState<SearchDocument[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const openDialog = useCallback(() => {
    setOpen(true);
    loadSearchDocuments()
      .then((loaded) => {
        setDocuments(loaded);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) setOpen(false);
        else openDialog();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [open, openDialog]);

  useEffect(() => {
    const handleOpenSearch = () => openDialog();
    window.addEventListener("maputnik-docs:open-search", handleOpenSearch);
    return () => window.removeEventListener("maputnik-docs:open-search", handleOpenSearch);
  }, [openDialog]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const triggerElement = triggerRef.current;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      triggerElement?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || documents) return;
    let cancelled = false;
    loadSearchDocuments()
      .then((loaded) => {
        if (cancelled) return;
        setDocuments(loaded);
        setLoadError(false);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, documents, loadAttempt]);

  const tokens = useMemo(() => tokenizeSearchQuery(query), [query]);
  const results = useMemo(
    () => (documents ? searchDocuments(documents, query, 12) : []),
    [documents, query]
  );

  useEffect(() => {
    resultRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((index) => (index - 1 + results.length) % results.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      resultRefs.current[activeIndex]?.click();
    }
  };

  // 门户（Portal）只在浏览器端挂载，避免与服务端静态渲染输出不一致。
  const dialog =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            className="search-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div className="search-dialog" role="dialog" aria-modal="true" aria-label="站内搜索">
              <div className="search-dialog-header">
                <SearchIcon />
                <input
                  ref={inputRef}
                  className="search-input"
                  type="search"
                  placeholder="搜索文档、接口、命令…"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  role="combobox"
                  aria-label="搜索查询"
                  aria-expanded={results.length > 0}
                  aria-controls="docs-search-results"
                />
                <button type="button" className="search-close" onClick={() => setOpen(false)} aria-label="关闭搜索">
                  Esc
                </button>
              </div>
              <div id="docs-search-results" className="search-results" role="listbox">
                {loadError ? (
                  <div className="search-state">
                    搜索索引加载失败。
                    <button
                      type="button"
                      onClick={() => {
                        setLoadError(false);
                        setLoadAttempt((attempt) => attempt + 1);
                      }}
                    >
                      重试
                    </button>
                  </div>
                ) : !documents ? (
                  <div className="search-state">正在加载搜索索引…</div>
                ) : results.length === 0 ? (
                  <div className="search-state">没有找到匹配“{query}”的内容。</div>
                ) : (
                  results.map((result, index) => {
                    const href = result.section?.anchor
                      ? `${result.document.url}#${result.section.anchor}`
                      : result.document.url;
                    const active = index === activeIndex;
                    return (
                      <a
                        key={`${result.document.url}-${result.section?.anchor || "top"}-${index}`}
                        ref={(element) => {
                          resultRefs.current[index] = element;
                        }}
                        className={`search-result${active ? " is-active" : ""}`}
                        href={href}
                        role="option"
                        aria-selected={active}
                        onClick={() => setOpen(false)}
                        onMouseEnter={() => setActiveIndex(index)}
                      >
                        <div className="search-result-title">
                          <Highlighted text={result.document.title} tokens={tokens} />
                          {result.section?.heading ? (
                            <span className="search-result-section">
                              <Highlighted text={result.section.heading} tokens={tokens} />
                            </span>
                          ) : null}
                        </div>
                        <p className="search-result-snippet">
                          <Highlighted
                            text={result.section?.content || result.document.description}
                            tokens={tokens}
                          />
                        </p>
                      </a>
                    );
                  })
                )}
              </div>
              <div className="search-footer">
                <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
                <span><kbd>Enter</kbd> 打开</span>
                <span><kbd>Esc</kbd> 关闭</span>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="search-trigger"
        onClick={openDialog}
        aria-label="搜索文档"
        aria-haspopup="dialog"
      >
        <SearchIcon />
        <span className="search-trigger-label">搜索文档</span>
        <kbd>⌘K</kbd>
      </button>
      {dialog}
    </>
  );
}
