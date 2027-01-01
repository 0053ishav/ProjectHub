import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { NotesWorkspace } from "@/components/notes-workspace";

export const dynamic = "force-dynamic";
export default async function WorkspaceNotesPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ data: notes }, { data: repositories }] = await Promise.all([
    admin.from("workspace_notes").select("id, title, content, document, pinned, created_at, updated_at").eq("user_id", user.id).order("pinned", { ascending: false }).order("updated_at", { ascending: false }),
    admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true }),
  ]);
  const projects = (repositories ?? []).map((item) => ({ repositoryId: item.repository_id, name: item.full_name, fullName: item.full_name }));
  const userLabel = user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.user_metadata?.user_name ?? user.email ?? "Signed in";
  return <NotesWorkspace scope="workspace" initialNotes={notes ?? []} projects={projects} userLabel={userLabel} email={user.email} />;
}
