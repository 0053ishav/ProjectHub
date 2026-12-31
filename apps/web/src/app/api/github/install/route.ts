import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/server-env";
import { publicEnv } from "@/lib/public-env";
import { createInstallState, INSTALL_STATE_COOKIE } from "@/lib/install-state";

export const runtime = "nodejs";

export async function GET() {
  const user = await requireUser();
  const { nonce, cookieValue } = createInstallState(user.id);
  const secure = publicEnv.siteUrl().startsWith("https://");
  const response = NextResponse.redirect(
    new URL(
      `https://github.com/apps/${encodeURIComponent(serverEnv.githubAppSlug())}/installations/new?state=${encodeURIComponent(nonce)}`,
    ),
  );

  response.cookies.set(INSTALL_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
