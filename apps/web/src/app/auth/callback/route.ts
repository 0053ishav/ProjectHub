import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/public-env";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  // In development, preserve the host that initiated OAuth (localhost or a LAN IP).
  // Production always uses the configured canonical application origin.
  const origin =
    process.env.NODE_ENV === "development"
      ? request.nextUrl.origin
      : publicEnv.siteUrl();

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  return NextResponse.redirect(new URL("/dashboard", origin), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
