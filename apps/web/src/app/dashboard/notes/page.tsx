import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { NotesWorkspace } from "@/components/notes-workspace";

export const dynamic = "force-dynamic";
export default async function WorkspaceNotesPage() {
  const user = await requireUser();
  const { data } = await createAdminClient().from("workspace_notes").select("id, title, content, pinned, created_at, updated_at")
    .eq("user_id", user.id).order("pinned", { ascending: false }).order("updated_at", { ascending: false });
  return <NotesWorkspace scope="workspace" initialNotes={data ?? []} />;
}
