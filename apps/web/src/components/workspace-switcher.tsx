import Link from "next/link";
import { ChevronsUpDown } from "lucide-react";

export function WorkspaceSwitcher({ className = "workspace-switcher" }: { className?: string }) {
  return (
    <details className={className}>
      <summary>
        <span className="workspace-avatar">W</span>
        <span><strong>My workspace</strong><small>Personal</small></span>
        <ChevronsUpDown className="switcher-chevron size-4" aria-hidden="true" />
      </summary>
      <div className="project-workspace-menu">
        <Link href="/dashboard">Personal workspace <span>✓</span></Link>
      </div>
    </details>
  );
}
