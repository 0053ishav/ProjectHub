"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PanelLeft } from "lucide-react";
import { usePathname } from "next/navigation";

type SidebarContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  isMobile: boolean;
};
const SidebarContext = React.createContext<SidebarContextValue | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) throw new Error("Sidebar components must be used within SidebarProvider.");
  return context;
}

export function SidebarProvider({ children, defaultOpen = true }: { children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [isMobile, setIsMobile] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => setIsMobile(media.matches);
    update();
    if (media.matches) setOpen(false);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  React.useEffect(() => {
    if (isMobile) setOpen(false);
  }, [pathname, isMobile]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape" && isMobile) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobile]);

  return (
    <SidebarContext.Provider value={{ open, setOpen, isMobile }}>
      <div data-sidebar-provider="" data-sidebar-open={open ? "true" : "false"} data-sidebar-mobile={isMobile ? "true" : "false"}>
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar({ children, className, collapsible = "icon" }: {
  children: React.ReactNode;
  className?: string;
  collapsible?: "icon" | "offcanvas" | "none";
}) {
  const { open, setOpen, isMobile } = useSidebar();
  const collapsed = !open && !isMobile && collapsible === "icon";
  const hidden = !open && isMobile;
  return (
    <>
      {isMobile && open && collapsible !== "none" ? <button type="button" className="sidebar-mobile-overlay" aria-label="Close navigation" onClick={() => setOpen(false)} /> : null}
      <aside className={cn("shadcn-sidebar", className)} data-state={open ? "expanded" : "collapsed"} data-collapsible={collapsible} data-mobile={isMobile ? "true" : "false"} data-hidden={hidden ? "true" : "false"} data-icon-collapsed={collapsed ? "true" : "false"}>
        {children}
      </aside>
    </>
  );
}

export function SidebarHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-header", className)}>{children}</div>;
}

export function SidebarContent({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-content", className)}>{children}</div>;
}

export function SidebarFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shadcn-sidebar-footer", className)}>{children}</div>;
}

export function SidebarTrigger({ className }: { className?: string }) {
  const { open, setOpen } = useSidebar();
  return (
    <button type="button" className={cn("sidebar-trigger", className)} aria-label="Toggle navigation" aria-expanded={open} title="Toggle navigation (Ctrl+B)" onClick={() => setOpen(!open)}>
      <PanelLeft className="size-4" aria-hidden="true" />
    </button>
  );
}
