import Link from "next/link";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { user_name?: string | null } | null;
};

export function WorkspaceSidebar({ user, active, projectContext = false }: { user: WorkspaceUser; active: "overview" | "projects" | "connections"; projectContext?: boolean }) {
  const label = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  return (
    <aside className={projectContext ? "workspace-sidebar project-global-sidebar" : "workspace-sidebar"}>
      <Link href="/" className="brand sidebar-brand">project<span>hub</span><span className="brand-mark">◈</span></Link>
      <div className="workspace-switcher"><span className="workspace-avatar">W</span><span><strong>My workspace</strong><small>Personal</small></span><span className="switcher-chevron">⌄</span></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Workspace navigation">
        <Link className={active === "overview" ? "sidebar-link active" : "sidebar-link"} href="/dashboard"><span className="nav-icon">▦</span>Overview</Link>
        <Link className={active === "projects" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/projects"><span className="nav-icon">◇</span>Projects</Link>
        <Link className={active === "connections" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/connections"><span className="nav-icon">⌘</span>Connections</Link>
      </nav>
      <div className="sidebar-label sidebar-resources-label">RESOURCES</div>
      <nav className="sidebar-nav sidebar-resources-nav" aria-label="Project Hub resources">
        <a className="sidebar-link" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer"><span className="nav-icon">◇</span>PHMS specification<span className="external-nav-mark">↗</span></a>
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-help"><span className="help-icon">?</span><span><strong>Built on PHMS</strong><small>Structured project docs</small></span></div>
        <div className="sidebar-user"><span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span><span className="sidebar-user-info"><strong>{label}</strong><small>Personal account</small></span><form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out">↗</Button></form></div>
      </div>
    </aside>
  );
}
