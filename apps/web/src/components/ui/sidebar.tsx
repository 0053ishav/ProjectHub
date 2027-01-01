"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PanelLeft } from "lucide-react";
import { usePathname } from "next/navigation";

type SidebarContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  isMobile: boolean;
  sidebarRef: React.RefObject<HTMLElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
};

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) throw new Error("Sidebar components must be used within SidebarProvider.");
  return context;
}

export function SidebarProvider({
  children,
  defaultOpen = true,
  storageKey = "project-hub-sidebar",
}: {
  children: React.ReactNode;
  defaultOpen?: boolean;
  storageKey?: string;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [isMobile, setIsMobile] = React.useState(false);
  const pathname = usePathname();
  const sidebarRef = React.useRef<HTMLElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const previousOpen = React.useRef(open);
  const desktopPreference = React.useRef(defaultOpen);
  const preferenceLoaded = React.useRef(false);
  const skipNextPersist = React.useRef(false);

  React.useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => {
      const mobile = media.matches;
      if (!preferenceLoaded.current) {
        try {
          const stored = window.localStorage.getItem(storageKey);
          if (stored === "expanded" || stored === "collapsed") desktopPreference.current = stored === "expanded";
        } catch {
          // Storage may be unavailable; retain the default preference.
        }
        preferenceLoaded.current = true;
        skipNextPersist.current = true;
      }
      setIsMobile(mobile);
      setOpen(mobile ? false : desktopPreference.current);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [storageKey]);

  React.useEffect(() => {
    if (isMobile) setOpen(false);
  }, [pathname, isMobile]);

  React.useEffect(() => {
    if (isMobile || !preferenceLoaded.current) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    desktopPreference.current = open;
    try {
      window.localStorage.setItem(storageKey, open ? "expanded" : "collapsed");
    } catch {
      // Sidebar remains usable when storage is unavailable.
    }
  }, [open, isMobile, storageKey]);

  React.useEffect(() => {
    if (!isMobile || !open) return;
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    window.addEventListener("hashchange", close);
    return () => {
      window.removeEventListener("popstate", close);
      window.removeEventListener("hashchange", close);
    };
  }, [isMobile, open]);

  React.useEffect(() => {
    if (!isMobile || !open) return;
    const previousOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isMobile, open]);

  React.useEffect(() => {
    if (!isMobile || !open) return;
    (contentRef.current ?? sidebarRef.current?.querySelector<HTMLElement>(".project-sidebar-scroll-area"))?.scrollTo({ top: 0, behavior: "instant" });
    const frame = window.requestAnimationFrame(() => {
      const first = sidebarRef.current?.querySelector<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      );
      (first ?? sidebarRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isMobile, open]);

  React.useEffect(() => {
    if (previousOpen.current && !open && isMobile) triggerRef.current?.focus();
    previousOpen.current = open;
  }, [open, isMobile]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (!isMobile || !open) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = sidebarRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isMobile, open]);

  const value = React.useMemo(
    () => ({ open, setOpen, isMobile, sidebarRef, contentRef, triggerRef }),
    [open, isMobile],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div data-sidebar-provider="" data-sidebar-open={open ? "true" : "false"} data-sidebar-mobile={isMobile ? "true" : "false"}>
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar({
  children,
  className,
  collapsible = "icon",
}: {
  children: React.ReactNode;
  className?: string;
  collapsible?: "icon" | "offcanvas" | "none";
}) {
  const { open, setOpen, isMobile, sidebarRef } = useSidebar();
  const collapsed = !open && !isMobile && collapsible === "icon";
  const hidden = !open && isMobile;

  const handleNavigation = (event: React.MouseEvent<HTMLElement>) => {
    if (!isMobile || !open) return;
    const target = event.target;
    if (target instanceof Element && target.closest("a[href]")) setOpen(false);
  };

  return (
    <>
      {isMobile && open && collapsible !== "none" ? (
        <button
          type="button"
          className="sidebar-mobile-overlay"
          aria-label="Close navigation"
          tabIndex={-1}
          onClick={() => setOpen(false)}
        />
      ) : null}
      <aside
        ref={sidebarRef}
        id="project-hub-navigation"
        className={cn("shadcn-sidebar", className)}
        data-state={open ? "expanded" : "collapsed"}
        data-collapsible={collapsible}
        data-mobile={isMobile ? "true" : "false"}
        data-hidden={hidden ? "true" : "false"}
        data-icon-collapsed={collapsed ? "true" : "false"}
        role={isMobile && open && collapsible !== "none" ? "dialog" : undefined}
        aria-modal={isMobile && open && collapsible !== "none" ? true : undefined}
        aria-label={isMobile && open && collapsible !== "none" ? "Navigation" : undefined}
        tabIndex={-1}
        onClickCapture={handleNavigation}
      >
        {children}
      </aside>
    </>
  );
}

export function SidebarHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-header", className)}>{children}</div>;
}

export function SidebarContent({ children, className }: { children: React.ReactNode; className?: string }) {
  const { contentRef } = useSidebar();
  return <div ref={contentRef} className={cn("shadcn-sidebar-content", className)}>{children}</div>;
}

export function SidebarFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-footer", className)}>{children}</div>;
}

export function SidebarTrigger({ className }: { className?: string }) {
  const { open, setOpen, isMobile, triggerRef } = useSidebar();
  return (
    <button
      ref={triggerRef}
      type="button"
      className={cn("sidebar-trigger", className)}
      aria-label={isMobile ? (open ? "Close navigation" : "Open navigation") : "Toggle sidebar"}
      aria-expanded={open}
      aria-controls="project-hub-navigation"
      title={isMobile ? (open ? "Close navigation" : "Open navigation") : "Toggle navigation (Ctrl+B)"}
      onClick={() => setOpen(!open)}
    >
      <PanelLeft className="size-4" aria-hidden="true" />
    </button>
  );
}
