import { notFound } from "next/navigation";
import { loadProjectWorkspace } from "@/lib/project-workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { NotesWorkspace } from "@/components/notes-workspace";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ repositoryId: string }> };
export default async function ProjectNotesPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const workspace = await loadProjectWorkspace(repositoryId);
  const { data } = await createAdminClient().from("project_notes").select("id, title, content, document, pinned, created_at, updated_at")
    .eq("user_id", workspace.user.id).eq("repository_id", repositoryId)
    .order("pinned", { ascending: false }).order("updated_at", { ascending: false });
  return <NotesWorkspace scope="project" repositoryId={repositoryId} projectName={workspace.snapshot?.project.name ?? workspace.repository.full_name}
    initialNotes={data ?? []} repository={workspace.repository} snapshot={workspace.snapshot} projects={workspace.projects}
    userLabel={workspace.userLabel} email={workspace.user.email} />;
}
