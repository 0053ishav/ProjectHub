"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ArrowRight, Command, FileText, FolderKanban, LayoutDashboard, Search, Cable, Route, Flag, Activity, Plus } from "lucide-react";

export type SearchItem = { label: string; href: string; group: string; keywords?: string };

const defaultItems: SearchItem[] = [
  { label: "Overview", href: "/dashboard", group: "Navigation", keywords: "workspace home" },
  { label: "All projects", href: "/dashboard/projects", group: "Navigation", keywords: "repositories directory" },
  { label: "Connections", href: "/dashboard/connections", group: "Navigation", keywords: "github installations" },
  { label: "Connect GitHub", href: "/api/github/install", group: "Actions", keywords: "add installation account", },
  { label: "PHMS specification", href: "https://github.com/0053ishav/phms", group: "Resources", keywords: "manifest documentation" },
];

const icons = {
  Navigation: LayoutDashboard,
  Projects: FolderKanban,
  Project: FolderKanban,
  Documentation: FileText,
  Actions: Plus,
  Resources: FileText,
  "Project resources": Activity,
  Roadmap: Route,
  Milestones: Flag,
  Connections: Cable,
} as const;

export function ProjectSidebarSearch({ items = [] }: { items?: SearchItem[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const all = [...items, ...defaultItems];
    const unique = Array.from(new Map(all.map((item) => [item.href, item])).values());
    const term = query.trim().toLowerCase();
    if (!term) return unique.slice(0, 8);
    return unique.filter((item) => [item.label, item.group, item.keywords ?? ""].join(" ").toLowerCase().includes(term)).slice(0, 10);
  }, [items, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      } else if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && results[activeIndex]) {
      window.location.assign(results[activeIndex].href);
    }
  }

  return (
    <>
      <button type="button" className="project-sidebar-search-trigger" onClick={() => setOpen(true)} aria-label="Search Project Hub" aria-keyshortcuts="Control+K Meta+K">
        <Search aria-hidden="true" />
        <span>Search anything...</span>
        <kbd><Command aria-hidden="true" /> K</kbd>
      </button>
      {open ? createPortal(
        <div className="command-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section className="command-dialog" role="dialog" aria-modal="true" aria-label="Search Project Hub">
            <div className="command-input-wrap">
              <Search aria-hidden="true" />
              <input ref={inputRef} value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }} onKeyDown={handleInputKeyDown} placeholder="Search projects, docs, and navigation..." aria-label="Search projects, docs, and navigation" />
              <kbd>ESC</kbd>
            </div>
            <div className="command-results" role="listbox" aria-label="Search results">
              {results.length ? results.map((item, index) => {
                const Icon = icons[item.group as keyof typeof icons] ?? FileText;
                return <Link key={item.href} href={item.href} role="option" aria-selected={activeIndex === index} className={"command-result" + (activeIndex === index ? " active" : "")} onMouseEnter={() => setActiveIndex(index)} onClick={() => setOpen(false)}>
                  <span className="command-result-icon"><Icon aria-hidden="true" /></span>
                  <span className="command-result-copy"><strong>{item.label}</strong><small>{item.group}</small></span>
                  <ArrowRight aria-hidden="true" className="command-result-arrow" />
                </Link>;
              }) : <div className="command-empty"><Search aria-hidden="true" /><strong>No results found</strong><span>Try another project, document, or page name.</span></div>}
            </div>
            <footer className="command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span><span><kbd>↵</kbd> to open</span><span><kbd>ESC</kbd> to close</span><span className="command-footer-brand">PROJECT HUB</span></footer>
          </section>
        </div>,
        document.body
      ) : null}
    </>
  );
}
