import Link from "next/link";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Cable, CircleHelp, ExternalLink, FolderKanban, LayoutDashboard, LogOut } from "lucide-react";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { user_name?: string | null } | null;
};

export function WorkspaceSidebar({ user, active, projectContext = false }: { user: WorkspaceUser; active: "overview" | "projects" | "connections"; projectContext?: boolean }) {
  const label = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  return (
    <aside className={projectContext ? "workspace-sidebar project-global-sidebar" : "workspace-sidebar"}>
      <Link href="/" className="brand sidebar-brand">project<span>hub</span><span className="brand-mark">◈</span></Link>
      <div className="workspace-switcher"><span className="workspace-avatar">W</span><span><strong>My workspace</strong><small>Personal</small></span><span className="switcher-chevron" aria-hidden="true">⌄</span></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Workspace navigation">
        <Link className={active === "overview" ? "sidebar-link active" : "sidebar-link"} href="/dashboard"><LayoutDashboard className="nav-icon size-4" aria-hidden="true" />Overview</Link>
        <Link className={active === "projects" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/projects"><FolderKanban className="nav-icon size-4" aria-hidden="true" />Projects</Link>
        <Link className={active === "connections" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/connections"><Cable className="nav-icon size-4" aria-hidden="true" />Connections</Link>
      </nav>
      <div className="sidebar-label sidebar-resources-label">RESOURCES</div>
      <nav className="sidebar-nav sidebar-resources-nav" aria-label="Project Hub resources">
        <a className="sidebar-link" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer"><FolderKanban className="nav-icon size-4" aria-hidden="true" />PHMS specification<ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></a>
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-help"><span className="help-icon"><CircleHelp className="size-4" aria-hidden="true" /></span><span><strong>Built on PHMS</strong><small>Structured project docs</small></span></div>
        <div className="sidebar-user"><span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span><span className="sidebar-user-info"><strong>{label}</strong><small>Personal account</small></span><form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form></div>
      </div>
    </aside>
  );
}
