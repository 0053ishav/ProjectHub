import { notFound } from "next/navigation";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { RoadmapView } from "@/components/phms-views";
import { loadProjectWorkspace } from "@/lib/project-workspace";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

export default async function ProjectRoadmapPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const { repository, snapshot, projects, userLabel, user } = await loadProjectWorkspace(repositoryId);
  const documents = (snapshot?.documents ?? []).filter((document) => document.status === "loaded" && document.parsed);
  const blocks = documents.flatMap((document) => (document.parsed?.structuredBlocks ?? [])
    .filter((block) => block.type === "roadmap").map((block) => ({ document, data: block.data })));
  const phaseCount = blocks.reduce((sum, item) => sum + ((item.data.phases as unknown[] | undefined)?.length ?? 0), 0);

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="roadmap">
      <section className="project-page-heading">
        <div className="eyebrow">DIRECTION & DELIVERY</div>
        <h1>Roadmap</h1>
        <p>Explore the phases and outcomes declared in this project's registered PHMS documents.</p>
        <div className="docs-page-meta"><span>{phaseCount} roadmap phases</span><span>{blocks.length} structured roadmap blocks</span><span>Branch: <code>{snapshot?.branch ?? repository.default_branch}</code></span></div>
      </section>
      {blocks.length ? blocks.map(({ document, data }, index) => (
        <section className="project-section roadmap-page-section" key={document.id + index}>
          <div className="structured-source">From {document.title} <span>· {document.path}</span></div>
          <RoadmapView data={data as { phases: never[] }} />
        </section>
      )) : <div className="workspace-empty compact"><h2>No roadmap defined</h2><p>Add a <code>yaml phms:roadmap</code> block to a registered PHMS document. Project Hub only displays roadmap data explicitly declared in the repository.</p></div>}
    </ProjectWorkspaceLayout>
  );
}
