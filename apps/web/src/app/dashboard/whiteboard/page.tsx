import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { WhiteboardWorkspace } from "@/components/whiteboard-workspace";

export const dynamic = "force-dynamic";
export default async function WhiteboardPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ data: boards }, { data: projects }] = await Promise.all([
    admin.from("whiteboards").select("id, repository_id, title, scene, created_at, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }),
    admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true }),
  ]);
  return <WhiteboardWorkspace initialBoards={boards ?? []} projects={projects ?? []} user={{ email: user.email, user_metadata: user.user_metadata }} />;
}
