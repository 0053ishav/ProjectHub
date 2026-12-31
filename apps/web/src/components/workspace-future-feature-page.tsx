import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Card } from "@/components/ui/card";
import { Activity, ArrowRight, BarChart3, CheckCircle2, CircleDot, CreditCard, LayoutTemplate, ShieldCheck, Users } from "lucide-react";

const features = {
  team: {
    title: "Team management",
    eyebrow: "COLLABORATION",
    description: "Bring people into a shared workspace and give them the right level of access to projects and connected repositories.",
    icon: Users,
    purpose: "Turn a personal workspace into a secure place where a team can collaborate without sharing one account.",
    capabilities: [
      ["Invite members", "Invite people by email, see invitation status, and let them join the right workspace."],
      ["Roles and permissions", "Define workspace roles and control who can manage settings, connections, and project access."],
      ["Membership lifecycle", "Review members, change roles, revoke access, and keep a clear record of membership changes."],
      ["Shared ownership", "Make projects and integrations belong to a workspace rather than one individual account."],
    ],
    foundations: ["Workspace-level identity and ownership model", "Invitation and membership persistence", "Authorization policies and role checks across every protected action"],
    boundary: "This page does not invite users or change access. The current product remains a personal-workspace experience.",
  },
  billing: {
    title: "Billing",
    eyebrow: "PLANS & USAGE",
    description: "Understand your plan, monitor usage, and manage payments when Project Hub introduces paid workspace tiers.",
    icon: CreditCard,
    purpose: "Make the commercial relationship transparent: what a workspace gets, what it uses, and what it pays.",
    capabilities: [
      ["Plans and entitlements", "Compare plan capabilities and see which limits or features apply to a workspace."],
      ["Usage overview", "Track billable usage such as connected projects, refresh volume, storage, or other clearly defined resources."],
      ["Invoices and payment methods", "Review invoices, update payment details, and access billing history."],
      ["Subscription management", "Upgrade, downgrade, or cancel a subscription with clear effective dates and consequences."],
    ],
    foundations: ["A validated pricing and packaging model", "Server-side entitlement and usage enforcement", "Payment provider integration and secure webhook handling"],
    boundary: "No payment method, subscription, price, or usage limit is configured. This is a product preview, not a billing portal.",
  },
  analytics: {
    title: "Analytics",
    eyebrow: "PROJECT INSIGHTS",
    description: "Turn trustworthy project data into useful signals about portfolio health, delivery progress, and documentation quality.",
    icon: BarChart3,
    purpose: "Help workspace owners spot trends and risks across projects without presenting guesses as facts.",
    capabilities: [
      ["Portfolio health trends", "See how explicit project statuses and validated health signals change over time."],
      ["Roadmap and milestone insights", "Understand milestone completion, overdue dates, and roadmap phase distribution using declared PHMS data."],
      ["Documentation coverage", "Track registered document availability, validation warnings, and snapshot freshness."],
      ["Time-based comparisons", "Compare periods only when enough historical, consistently defined data exists."],
    ],
    foundations: ["Defined metric names and calculation rules", "Reliable historical snapshots or event data", "Clear handling for missing, stale, and incomplete source data"],
    boundary: "Current snapshot counts and refresh timestamps are not analytics. No trend or performance data is fabricated here.",
  },
  activity: {
    title: "Activity feed",
    eyebrow: "WORKSPACE EVENTS",
    description: "A chronological record of meaningful changes across your connected repositories and Project Hub workspace.",
    icon: Activity,
    purpose: "Answer what changed, where it changed, who or what triggered it, and when it happened.",
    capabilities: [
      ["Repository events", "Surface relevant commits, pull requests, releases, and other supported GitHub events."],
      ["Workspace events", "Show project connections, repository selection changes, and future member or settings changes."],
      ["Context and attribution", "Identify the project, actor, event source, timestamp, and a safe link to the originating record."],
      ["Filtering", "Filter by project, event type, actor, and time range so important changes are easy to find."],
    ],
    foundations: ["Verified event ingestion, likely through GitHub webhooks", "Event schema, deduplication, and retention policy", "Authorization checks before showing private repository events"],
    boundary: "Snapshot refresh metadata is provenance, not an activity feed. This screen does not invent commits or user actions.",
  },
  templates: {
    title: "Templates",
    eyebrow: "REUSABLE STARTING POINTS",
    description: "Start consistent projects faster with reusable PHMS-compatible project and documentation structures.",
    icon: LayoutTemplate,
    purpose: "Reduce setup work while keeping new projects consistent, understandable, and valid from day one.",
    capabilities: [
      ["Project starters", "Choose a starter structure with a PHMS manifest and a useful set of registered documents."],
      ["Document templates", "Create consistent PRDs, roadmaps, milestone plans, architecture notes, and other supported docs."],
      ["Guided customization", "Provide project-specific values and adapt optional sections before creating a repository."],
      ["Validation and versioning", "Validate template output against a supported PHMS version and track template revisions."],
    ],
    foundations: ["Curated and versioned PHMS-compatible template definitions", "A safe repository creation or export workflow", "Validation against supported PHMS schemas"],
    boundary: "No repository is created and no files are generated from this preview. Templates will need a defined creation and application workflow.",
  },
} as const;

type FeatureKey = keyof typeof features;

export async function WorkspaceFutureFeaturePage({ feature }: { feature: FeatureKey }) {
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
  const item = features[feature];
  const Icon = item.icon;

  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={user} active={feature} projects={projectSwitcherItems} />
        <section className="workspace-main">
          <header className="workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projectSwitcherItems} />
            <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span className="breadcrumb-separator">/</span><strong>{item.title}</strong></div>
            <div className="workspace-top-actions"><span className="live-indicator"><i /> Product roadmap</span><ThemeToggle /></div>
          </header>
          <div className="workspace-content">
            <div className="workspace-future-heading">
              <div className="workspace-future-title-row">
                <span className="workspace-future-icon"><Icon aria-hidden="true" /></span>
                <span className="workspace-future-status"><CircleDot aria-hidden="true" /> PLANNED FEATURE</span>
              </div>
              <div className="eyebrow">{item.eyebrow}</div>
              <h1>{item.title}</h1>
              <p>{item.description}</p>
            </div>

            <Card className="workspace-future-purpose">
              <div><span className="workspace-future-kicker">THE INTENT</span><h2>What this feature will do</h2><p>{item.purpose}</p></div>
            </Card>

            <div className="workspace-future-grid">
              <Card className="workspace-future-card">
                <div className="workspace-future-card-heading"><h2>Planned capabilities</h2><span>{item.capabilities.length} areas</span></div>
                <div className="workspace-future-capabilities">
                  {item.capabilities.map(([title, description]) => <div className="workspace-future-capability" key={title}><span><CheckCircle2 aria-hidden="true" /></span><div><h3>{title}</h3><p>{description}</p></div></div>)}
                </div>
              </Card>
              <Card className="workspace-future-card">
                <div className="workspace-future-card-heading"><h2>What needs to exist first</h2></div>
                <ul className="workspace-future-foundations">{item.foundations.map((foundation) => <li key={foundation}><ArrowRight aria-hidden="true" />{foundation}</li>)}</ul>
                <div className="workspace-future-boundary"><ShieldCheck aria-hidden="true" /><p>{item.boundary}</p></div>
              </Card>
            </div>

            <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> PRODUCT ROADMAP</span><span>Planned scope can evolve as the product develops.</span></footer>
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
