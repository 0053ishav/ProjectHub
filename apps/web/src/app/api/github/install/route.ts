import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { serverEnv, publicEnv } from "@/lib/env";
import { INSTALL_STATE_COOKIE } from "@/lib/install-state";

export const runtime = "nodejs";

export async function GET(_request: NextRequest) {
  await requireUser();

  const state = randomBytes(32).toString("base64url");
  const secure = publicEnv.siteUrl().startsWith("https://");
  const response = NextResponse.redirect(
    new URL(
      `https://github.com/apps/${encodeURIComponent(serverEnv.githubAppSlug())}/installations/new?state=${encodeURIComponent(state)}`,
    ),
  );

  response.cookies.set(INSTALL_STATE_COOKIE, state, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
