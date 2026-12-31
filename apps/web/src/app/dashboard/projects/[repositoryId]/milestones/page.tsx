import { notFound } from "next/navigation";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { MilestonesView } from "@/components/phms-views";
import { loadProjectWorkspace } from "@/lib/project-workspace";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

export default async function ProjectMilestonesPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const { repository, snapshot, projects, userLabel, user } = await loadProjectWorkspace(repositoryId);
  const documents = (snapshot?.documents ?? []).filter((document) => document.status === "loaded" && document.parsed);
  const blocks = documents.flatMap((document) => (document.parsed?.structuredBlocks ?? [])
    .filter((block) => block.type === "milestones").map((block) => ({ document, data: block.data })));
  const milestoneCount = blocks.reduce((sum, item) => sum + ((item.data.milestones as unknown[] | undefined)?.length ?? 0), 0);

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="milestones">
      <section className="project-page-heading">
        <div className="eyebrow">OUTCOMES & EXIT CRITERIA</div>
        <h1>Milestones</h1>
        <p>Review delivery goals, target dates, deliverables and exit criteria declared in PHMS.</p>
        <div className="docs-page-meta"><span>{milestoneCount} milestones</span><span>{blocks.length} structured milestone blocks</span><span>Branch: <code>{snapshot?.branch ?? repository.default_branch}</code></span></div>
      </section>
      {blocks.length ? blocks.map(({ document, data }, index) => (
        <section className="project-section milestones-page-section" key={document.id + index}>
          <div className="structured-source">From {document.title} <span>· {document.path}</span></div>
          <MilestonesView data={data as { milestones: never[] }} />
        </section>
      )) : <div className="workspace-empty compact"><h2>No milestones defined</h2><p>Add a <code>yaml phms:milestones</code> block to a registered PHMS document. Project Hub does not infer milestones from prose or checklists.</p></div>}
    </ProjectWorkspaceLayout>
  );
}
