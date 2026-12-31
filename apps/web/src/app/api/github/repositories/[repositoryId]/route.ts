import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, isPositiveSafeInteger, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ repositoryId: string }> };

export async function DELETE(request: NextRequest, context: Context) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) {
    return jsonError("Request origin is not allowed.", 403);
  }

  const { repositoryId: rawId } = await context.params;
  if (!/^[1-9]\d*$/.test(rawId)) return jsonError("A valid repository ID is required.");
  const repositoryId = Number(rawId);
  if (!isPositiveSafeInteger(repositoryId)) return jsonError("A valid repository ID is required.");

  const admin = createAdminClient();
  const { data: repository, error: lookupError } = await admin
    .from("selected_repositories")
    .select("id, full_name")
    .eq("user_id", user.id)
    .eq("repository_id", repositoryId)
    .maybeSingle();

  if (lookupError) return jsonError("Repository could not be checked.", 500);
  if (!repository) return jsonError("Repository not found in this workspace.", 404);

  const { error } = await admin
    .from("selected_repositories")
    .delete()
    .eq("user_id", user.id)
    .eq("repository_id", repositoryId);

  if (error) return jsonError("Repository could not be removed. Please retry.", 500);

  return Response.json({ removed: true, repository: repository.full_name }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
