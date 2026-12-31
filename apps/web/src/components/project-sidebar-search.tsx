"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";

type SearchItem = { label: string; href: string; group: string };

export function ProjectSidebarSearch({ items }: { items: SearchItem[] }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === "Escape") {
        setQuery("");
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const results = useMemo(() => {
    const value = query.trim().toLowerCase();
    return value
      ? items.filter((item) => item.label.toLowerCase().includes(value) || item.group.toLowerCase().includes(value)).slice(0, 8)
      : [];
  }, [items, query]);

  return (
    <div className="project-sidebar-search">
      <label className="project-search-field">
        <span aria-hidden="true">⌕</span>
        <Input
          ref={inputRef}
          aria-label="Search project navigation"
          type="search"
          placeholder="Search..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="project-search-input"
        />
        <kbd>⌘ K</kbd>
      </label>
      {query.trim() ? (
        <div className="project-search-results" role="listbox" aria-label="Search results">
          {results.length ? results.map((item) => (
            <Link key={item.href} href={item.href} className="project-search-result" onClick={() => setQuery("")}>
              <span>{item.label}</span><small>{item.group}</small>
            </Link>
          )) : <p className="project-search-empty">No matching navigation items</p>}
        </div>
      ) : null}
    </div>
  );
}
