"use client";

import * as React from "react";
import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getSnapshot() {
  return window.location.hash;
}

function getServerSnapshot() {
  return "";
}

export function DocumentationAnchorLink({
  documentId,
  className,
  children,
}: {
  documentId: string;
  className?: string;
  children: React.ReactNode;
}) {
  const hash = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const href = "#doc-" + documentId;
  const active = hash === href;

  return (
    <a href={href} className={className} aria-current={active ? "location" : undefined}>
      {children}
    </a>
  );
}
