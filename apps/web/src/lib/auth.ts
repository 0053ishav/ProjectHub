import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireUser() {
  const supabase = await createClient();
  // Verify identity with Auth and reject tokens whose session row has been revoked.
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");

  const { data: active, error: sessionError } = await supabase.rpc("is_my_auth_session_active");
  if (sessionError || active !== true) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?session=revoked");
  }
  return data.user;
}
