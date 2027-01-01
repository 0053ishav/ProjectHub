import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";
const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const scopeOf = (value: unknown) => value === "project" ? "project" : value === "workspace" ? "workspace" : null;
const noteColumns = "id, title, content, document, pinned, created_at, updated_at";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const scope = scopeOf(request.nextUrl.searchParams.get("scope"));
  if (!scope) return jsonError("A valid note scope is required.");
  const repositoryId = Number(request.nextUrl.searchParams.get("repositoryId"));
  if (scope === "project" && (!Number.isSafeInteger(repositoryId) || repositoryId <= 0)) return jsonError("A valid repository ID is required.");
  const admin = createAdminClient();
  let query = admin.from(scope === "project" ? "project_notes" : "workspace_notes")
    .select(noteColumns).eq("user_id", user.id)
    .order("pinned", { ascending: false }).order("updated_at", { ascending: false });
  if (scope === "project") query = query.eq("repository_id", repositoryId);
  const { data, error } = await query;
  if (error) return jsonError("Notes could not be loaded.", 500);
  return Response.json({ notes: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as Record<string, unknown>;
  const scope = scopeOf(input.scope);
  if (!scope) return jsonError("A valid note scope is required.");
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const content = typeof input.content === "string" ? input.content : "";
  if (!title || title.length > 160 || content.length > 1_048_576) return jsonError("Note title or content is invalid.");
  if (input.document !== undefined && (!Array.isArray(input.document) || JSON.stringify(input.document).length > 1_048_576)) {
    return jsonError("Note document is invalid or too large.");
  }
  const admin = createAdminClient();
  const values = {
    user_id: user.id,
    title,
    content,
    document: input.document ?? null,
    pinned: input.pinned === true,
  };
  let result;
  if (scope === "project") {
    const repositoryId = Number(input.repositoryId);
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) return jsonError("A valid repository ID is required.");
    const { data: repository } = await admin.from("selected_repositories").select("repository_id").eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
    if (!repository) return jsonError("Project not found in this workspace.", 404);
    result = await admin.from("project_notes").insert({ ...values, repository_id: repositoryId }).select(noteColumns).single();
  } else {
    result = await admin.from("workspace_notes").insert(values).select(noteColumns).single();
  }
  if (result.error) return jsonError("Note could not be created.", 500);
  return Response.json({ note: result.data }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as Record<string, unknown>;
  const scope = scopeOf(input.scope);
  if (!scope || !validId(input.id)) return jsonError("A valid note and scope are required.");
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.title !== undefined) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 160) return jsonError("Note title is invalid.");
    updates.title = input.title.trim();
  }
  if (input.content !== undefined) {
    if (typeof input.content !== "string" || input.content.length > 1_048_576) return jsonError("Note content is invalid.");
    updates.content = input.content;
  }
  if (input.document !== undefined) {
    if (!Array.isArray(input.document) || JSON.stringify(input.document).length > 1_048_576) return jsonError("Note document is invalid or too large.");
    updates.document = input.document;
  }
  if (input.pinned !== undefined) {
    if (typeof input.pinned !== "boolean") return jsonError("Pinned must be a boolean.");
    updates.pinned = input.pinned;
  }
  const admin = createAdminClient();
  let query = admin.from(scope === "project" ? "project_notes" : "workspace_notes")
    .update(updates).eq("id", input.id).eq("user_id", user.id);
  if (scope === "project") {
    const repositoryId = Number(input.repositoryId);
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) return jsonError("A valid repository ID is required.");
    query = query.eq("repository_id", repositoryId);
  }
  const { data, error } = await query.select(noteColumns).maybeSingle();
  if (error) return jsonError("Note could not be updated.", 500);
  if (!data) return jsonError("Note not found.", 404);
  return Response.json({ note: data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  const scope = scopeOf(request.nextUrl.searchParams.get("scope"));
  const id = request.nextUrl.searchParams.get("id");
  if (!scope || !validId(id)) return jsonError("A valid note and scope are required.");
  const admin = createAdminClient();
  let query = admin.from(scope === "project" ? "project_notes" : "workspace_notes").delete().eq("id", id).eq("user_id", user.id);
  if (scope === "project") {
    const repositoryId = Number(request.nextUrl.searchParams.get("repositoryId"));
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) return jsonError("A valid repository ID is required.");
    query = query.eq("repository_id", repositoryId);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return jsonError("Note could not be deleted.", 500);
  if (!data) return jsonError("Note not found.", 404);
  return Response.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
