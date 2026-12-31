import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_auth_sessions");
  if (error) return Response.json({ error: "Active sessions could not be loaded." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  const sessions = (data ?? []).map((session: { session_id: string; created_at: string; last_active_at: string | null; user_agent: string | null; ip_address: string | null; is_current: boolean }) => ({
    id: session.session_id,
    createdAt: session.created_at,
    lastActiveAt: session.last_active_at,
    userAgent: session.user_agent,
    ipAddress: session.ip_address,
    current: session.is_current,
  }));
  return Response.json({ sessions }, { headers: { "Cache-Control": "private, no-store" } });
}
