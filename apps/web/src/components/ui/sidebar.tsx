"use client";

import * as React from "react";
import { Dialog } from "@base-ui/react/dialog";
import { usePathname } from "next/navigation";
import { PanelLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";

const MOBILE_QUERY = "(max-width: 760px)";

function subscribeToMobileQuery(callback: () => void) {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileServerSnapshot() {
  return false;
}

type SidebarContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  isMobile: boolean;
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
  const [desktopOpen, setDesktopOpen] = React.useState(defaultOpen);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const isMobile = React.useSyncExternalStore(
    subscribeToMobileQuery,
    getMobileSnapshot,
    getMobileServerSnapshot,
  );
  const pathname = usePathname();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const didMount = React.useRef(false);
  const open = isMobile ? mobileOpen : desktopOpen;

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored === "expanded" || stored === "collapsed") {
        setDesktopOpen(stored === "expanded");
      }
    } catch {
      // Storage may be unavailable; keep the configured default.
    }
  }, [storageKey]);

  React.useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    try {
      window.localStorage.setItem(storageKey, desktopOpen ? "expanded" : "collapsed");
    } catch {
      // The sidebar remains usable when storage is unavailable.
    }
  }, [desktopOpen, storageKey]);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const close = () => setMobileOpen(false);
    window.addEventListener("popstate", close);
    window.addEventListener("hashchange", close);
    return () => {
      window.removeEventListener("popstate", close);
      window.removeEventListener("hashchange", close);
    };
  }, [isMobile, mobileOpen]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role='textbox'], [contenteditable='true']"))
      ) {
        return;
      }
      event.preventDefault();
      if (isMobile) setMobileOpen((value) => !value);
      else setDesktopOpen((value) => !value);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isMobile]);

  const setOpen = React.useCallback((next: boolean) => {
    if (isMobile) setMobileOpen(next);
    else setDesktopOpen(next);
  }, [isMobile]);

  const value = React.useMemo(
    () => ({ open, setOpen, isMobile, triggerRef }),
    [open, setOpen, isMobile],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div data-sidebar-provider="" data-sidebar-open={open ? "true" : "false"} data-sidebar-mobile={isMobile ? "true" : "false"}>
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

function SidebarPanel({
  children,
  className,
  collapsed,
  mobile = false,
  onNavigate,
}: {
  children: React.ReactNode;
  className?: string;
  collapsed: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <aside
      id="project-hub-navigation"
      className={cn("shadcn-sidebar", className)}
      data-state={collapsed ? "collapsed" : "expanded"}
      data-mobile={mobile ? "true" : "false"}
      data-icon-collapsed={collapsed ? "true" : "false"}
      onClickCapture={(event) => {
        if (event.target instanceof Element && event.target.closest("a[href]")) onNavigate?.();
      }}
    >
      {children}
    </aside>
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
  const { open, setOpen, isMobile, triggerRef } = useSidebar();
  const collapsed = !open && collapsible === "icon";
  const mobileDialogOpen = isMobile && open && collapsible !== "none";

  return (
    <>
      <div className="sidebar-desktop-panel" data-mobile-hidden={isMobile ? "true" : "false"}>
        <SidebarPanel className={className} collapsed={!isMobile && collapsed}>
          {children}
        </SidebarPanel>
      </div>
      {collapsible !== "none" ? (
        <Dialog.Root
          open={mobileDialogOpen}
          onOpenChange={(nextOpen) => {
            if (isMobile) setOpen(nextOpen);
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="sidebar-dialog-backdrop" />
            <Dialog.Viewport className="sidebar-dialog-viewport">
              <Dialog.Popup
                className="sidebar-dialog-popup"
                finalFocus={triggerRef}
                aria-label="Navigation"
              >
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <SidebarPanel
                  className={className}
                  collapsed={false}
                  mobile
                  onNavigate={() => setOpen(false)}
                >
                  <Dialog.Close className="sidebar-dialog-close" aria-label="Close navigation">
                    <X aria-hidden="true" />
                  </Dialog.Close>
                  {children}
                </SidebarPanel>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </>
  );
}

export function SidebarHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-header", className)}>{children}</div>;
}

export function SidebarContent({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div data-sidebar-scroll-region="" className={cn("shadcn-sidebar-content", className)}>{children}</div>;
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
