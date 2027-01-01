import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGitHubApp } from "@/lib/github-app";
import { INSTALL_STATE_COOKIE, isValidInstallState } from "@/lib/install-state";
import { publicEnv } from "@/lib/public-env";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const origin = publicEnv.siteUrl();
  const state = request.nextUrl.searchParams.get("state");
  const cookieValue = request.cookies.get(INSTALL_STATE_COOKIE)?.value;

  const fail = (reason: string) => {
    const response = NextResponse.redirect(
      new URL(`/dashboard/connections?github_error=${encodeURIComponent(reason)}`, origin),
    );
    response.cookies.delete(INSTALL_STATE_COOKIE);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };

  const user = await requireUser();
  if (!isValidInstallState(cookieValue, state, user.id)) return fail("invalid_state");

  const setupAction = request.nextUrl.searchParams.get("setup_action");
  if (setupAction === "request") return fail("installation_request_pending");
  if (!request.nextUrl.searchParams.has("installation_id")) return fail("installation_cancelled");
  if (setupAction !== "install" && setupAction !== "update") return fail("invalid_setup_action");

  const rawInstallationId = request.nextUrl.searchParams.get("installation_id");
  const installationId = Number(rawInstallationId);
  if (!rawInstallationId || !Number.isSafeInteger(installationId) || installationId <= 0) {
    return fail("invalid_installation");
  }

  const github = createGitHubApp();
  try {
    const installation = await github.getInstallation(installationId);
    if (installation.suspendedAt) return fail("installation_suspended");

    // Verify the installation is live and can issue a repository token before persisting it.
    const token = await github.createInstallationToken(installationId);
    await github.listInstallationRepositories(token.token);

    const admin = createAdminClient();
    const { error } = await admin.from("github_installations").upsert({
      user_id: user.id,
      installation_id: installation.id,
      account_login: installation.accountLogin,
      account_type: installation.accountType,
      repository_selection: installation.repositorySelection,
      suspended_at: installation.suspendedAt,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,installation_id" });

    if (error) throw error;

    // Installation only grants access. The user explicitly chooses which repositories
    // Project Hub should integrate on the next screen.
    const response = NextResponse.redirect(
      new URL(`/dashboard/repositories?installationId=${installation.id}&onboarding=1`, origin),
    );
    response.cookies.delete(INSTALL_STATE_COOKIE);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return fail("installation_verification_failed");
  }
}
