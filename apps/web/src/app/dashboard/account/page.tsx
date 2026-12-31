import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Card } from "@/components/ui/card";
import { DestructiveAction } from "@/components/destructive-action";
import { AccountProfileForm } from "@/components/account-profile-form";
import { AccountDataExport } from "@/components/account-data-export";
import { ArrowUpRight, Fingerprint, LockKeyhole, Palette, UserRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ data: repositories }, { data: snapshots }] = await Promise.all([
    admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true }),
    admin.from("project_snapshots").select("repository_id, project_name").eq("user_id", user.id),
  ]);
  const projectNames = new Map((snapshots ?? []).map((item) => [Number(item.repository_id), item.project_name]));
  const projectSwitcherItems = (repositories ?? []).map((item) => ({
    repositoryId: item.repository_id,
    name: projectNames.get(Number(item.repository_id)) ?? item.full_name,
    fullName: item.full_name,
  }));
  const metadata = user.user_metadata ?? {};
  const displayName = metadata.full_name ?? metadata.name ?? metadata.user_name ?? "Project Hub user";
  const providers = user.app_metadata?.providers ?? (user.app_metadata?.provider ? [user.app_metadata.provider] : []);
  const providerLabel = providers.length ? providers.map((provider: string) => provider === "github" ? "GitHub" : provider).join(", ") : "Managed by authentication provider";
  const initials = String(displayName).split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase() || "U";

  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={user} active="account" projects={projectSwitcherItems} />
        <section className="workspace-main">
          <header className="workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projectSwitcherItems} />
            <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span className="breadcrumb-separator">/</span><strong>Account</strong></div>
            <div className="workspace-top-actions"><span className="live-indicator"><i /> Personal account</span></div>
          </header>
          <div className="workspace-content">
            <div className="dashboard-intro">
              <div><div className="eyebrow">PERSONAL</div><h1>Account</h1><p>Manage your personal identity, sign-in details, and preferences.</p></div>
            </div>

            <section className="workspace-settings-grid" aria-label="Account settings">
              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><UserRound aria-hidden="true" /></span><div><h2>Profile</h2><p>Your identity in Project Hub.</p></div></div>
                <div className="account-profile-summary">
                  <span className="account-profile-avatar" aria-hidden="true">{initials}</span>
                  <div><strong>{displayName}</strong><small>{user.email ?? "No email provided by sign-in provider"}</small></div>
                </div>
                <AccountProfileForm displayName={String(displayName)} email={user.email ?? ""} />
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><Fingerprint aria-hidden="true" /></span><div><h2>Authentication</h2><p>How you access Project Hub.</p></div></div>
                <dl className="workspace-settings-details">
                  <div><dt>Sign-in provider</dt><dd>{providerLabel}</dd></div>
                  <div><dt>Email verification</dt><dd>{user.email_confirmed_at ? "Verified" : "Not confirmed"}</dd></div>
                  <div><dt>Account created</dt><dd>{user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : "Unavailable"}</dd></div>
                  <div><dt>Last sign-in</dt><dd>{user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString() : "Unavailable"}</dd></div>
                </dl>
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><Palette aria-hidden="true" /></span><div><h2>Appearance</h2><p>Choose how Project Hub looks on this device.</p></div></div>
                <div className="account-preference-row"><div><strong>Theme</strong><small>Switch between light and dark appearance.</small></div><ThemeToggle /></div>
                <p className="workspace-settings-note">Your theme preference is stored locally in this browser.</p>
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><LockKeyhole aria-hidden="true" /></span><div><h2>Security</h2><p>Account access and available controls.</p></div></div>
                <ul className="workspace-settings-points">
                  <li>Sign-in is handled by the configured authentication provider.</li>
                  <li>Use the sign-out control in the sidebar to end your current session.</li>
                  <li>End all active Project Hub sessions across your devices when needed.</li>
                  <li>Individual device sessions are not listed by the current Auth integration; global revocation is available below.</li>
                </ul>
                <DestructiveAction
                  endpoint="/api/account/sessions"
                  method="POST"
                  label="Sign out all sessions"
                  confirmTitle="Sign out of Project Hub on all devices?"
                  confirmMessage="All active Project Hub sessions will be revoked, including this browser. You will need to sign in again."
                  successMessage=""
                  redirectTo="/login"
                  icon="logout"
                  variant="outline"
                />
                <Link className="workspace-settings-inline-link" href="/dashboard/settings">Review workspace access <ArrowUpRight className="size-3" aria-hidden="true" /></Link>
              </Card>
            </section>

            <Card className="workspace-settings-card account-export-card">
              <div className="workspace-settings-card-heading"><span><Fingerprint aria-hidden="true" /></span><div><h2>Personal data</h2><p>Take a copy of your Project Hub account and workspace data.</p></div></div>
              <p className="workspace-settings-note">The export includes your profile details, GitHub installation records, selected repositories, and stored PHMS snapshots. It never includes GitHub credentials or application secrets.</p>
              <AccountDataExport />
            </Card>

            <Card className="workspace-settings-card account-danger-zone">
              <div className="workspace-settings-card-heading"><span><LockKeyhole aria-hidden="true" /></span><div><h2>Danger zone</h2><p>Permanent actions affecting your personal Project Hub account.</p></div></div>
              <div className="account-danger-content">
                <div>
                  <strong>Delete account</strong>
                  <p>Permanently delete your Project Hub account, GitHub connection records, selected repositories, and cached project snapshots. This does not delete GitHub repositories or uninstall the GitHub App from GitHub.</p>
                </div>
                <DestructiveAction
                  endpoint="/api/account/delete"
                  method="POST"
                  body={{ confirmation: "DELETE" }}
                  label="Delete account"
                  confirmTitle="Permanently delete your Project Hub account?"
                  confirmMessage="This removes your account and all Project Hub data associated with it. This cannot be undone."
                  confirmationText="DELETE"
                  successMessage=""
                  redirectTo="/login?deleted=1"
                  variant="destructive"
                />
              </div>
              <p className="workspace-settings-note">For security, deletion is allowed only within 10 minutes of your latest sign-in. If your sign-in is older, sign out and sign in again before retrying.</p>
            </Card>

            <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> ACCOUNT</span><span>Personal account settings are separate from workspace configuration.</span></footer>
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
