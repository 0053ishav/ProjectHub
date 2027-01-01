"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { publicEnv } from "@/lib/public-env";

export function SignInButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const authOrigin =
      process.env.NODE_ENV === "development"
        ? window.location.origin
        : publicEnv.siteUrl();
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo: `${authOrigin}/auth/callback`,
      },
    });
    if (authError) {
      setError("Could not start GitHub sign-in. Check the Supabase GitHub provider configuration.");
      setLoading(false);
    }
  }

  return (
    <div className="stack">
      <button className="button button-primary button-wide" onClick={signIn} disabled={loading}>
        <span aria-hidden="true">⌘</span>
        {loading ? "Redirecting to GitHub…" : "Continue with GitHub"}
      </button>
      {error ? <p className="notice error">{error}</p> : null}
    </div>
  );
}
