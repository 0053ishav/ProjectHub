import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";
const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const emptyScene = { type: "excalidraw", version: 2, source: "project-hub", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} };
const MAX_SCENE_BYTES = 16_777_216;

export async function GET() {
  const user = await requireUser();
  const { data, error } = await createAdminClient().from("whiteboards")
    .select("id, repository_id, title, scene, created_at, updated_at")
    .eq("user_id", user.id).order("updated_at", { ascending: false });
  if (error) return jsonError("Whiteboards could not be loaded.", 500);
  return Response.json({ boards: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as Record<string, unknown>;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > 160) return jsonError("Board title is invalid.");
  const repositoryId = input.repositoryId === null || input.repositoryId === undefined ? null : Number(input.repositoryId);
  if (repositoryId !== null && (!Number.isSafeInteger(repositoryId) || repositoryId <= 0)) return jsonError("A valid project link is required.");
  const scene = input.scene ?? emptyScene;
  if (!scene || typeof scene !== "object" || Array.isArray(scene) || JSON.stringify(scene).length > MAX_SCENE_BYTES) return jsonError("Board scene is invalid or too large.");
  const admin = createAdminClient();
  if (repositoryId !== null) {
    const { data: repository } = await admin.from("selected_repositories").select("repository_id").eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
    if (!repository) return jsonError("Project not found in this workspace.", 404);
  }
  const { data, error } = await admin.from("whiteboards").insert({ user_id: user.id, repository_id: repositoryId, title, scene })
    .select("id, repository_id, title, scene, created_at, updated_at").single();
  if (error) return jsonError("Whiteboard could not be created.", 500);
  return Response.json({ board: data }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as Record<string, unknown>;
  if (!validId(input.id)) return jsonError("A valid board ID is required.");
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.title !== undefined) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 160) return jsonError("Board title is invalid.");
    updates.title = input.title.trim();
  }
  if (input.scene !== undefined) {
    if (!input.scene || typeof input.scene !== "object" || Array.isArray(input.scene) || JSON.stringify(input.scene).length > MAX_SCENE_BYTES) return jsonError("Board scene is invalid or too large.");
    updates.scene = input.scene;
  }
  if (input.repositoryId !== undefined) {
    const repositoryId = input.repositoryId === null ? null : Number(input.repositoryId);
    if (repositoryId !== null && (!Number.isSafeInteger(repositoryId) || repositoryId <= 0)) return jsonError("A valid project link is required.");
    if (repositoryId !== null) {
      const { data: repository } = await createAdminClient().from("selected_repositories").select("repository_id").eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
      if (!repository) return jsonError("Project not found in this workspace.", 404);
    }
    updates.repository_id = repositoryId;
  }
  const { data, error } = await createAdminClient().from("whiteboards").update(updates).eq("id", input.id).eq("user_id", user.id)
    .select("id, repository_id, title, scene, created_at, updated_at").maybeSingle();
  if (error) return jsonError("Whiteboard could not be updated.", 500);
  if (!data) return jsonError("Whiteboard not found.", 404);
  return Response.json({ board: data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  const id = request.nextUrl.searchParams.get("id");
  if (!validId(id)) return jsonError("A valid board ID is required.");
  const { data, error } = await createAdminClient().from("whiteboards").delete().eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error) return jsonError("Whiteboard could not be deleted.", 500);
  if (!data) return jsonError("Whiteboard not found.", 404);
  return Response.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
