import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SignInButton } from "@/components/sign-in-button";

type Props = { searchParams: Promise<{ error?: string; deleted?: string; session?: string }> };

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: Props) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/dashboard");

  const params = await searchParams;
  return (
    <main className="auth-shell">
      <div className="auth-card">
        <a className="brand" href="/">project<span>hub</span></a>
        <div className="eyebrow">YOUR PROJECTS, ONE PLACE</div>
        <h1>See the whole picture.</h1>
        <p className="muted">Connect GitHub and bring your PHMS projects into one clear workspace.</p>
        {params.deleted === "1" ? <p className="notice success">Your Project Hub account has been permanently deleted.</p> : null}
        {params.session === "revoked" ? <p className="notice">This session is no longer active. Sign in again to continue.</p> : null}
        {params.error ? <p className="notice error">GitHub sign-in could not be completed. Please try again.</p> : null}
        <SignInButton />
        <p className="fine-print">Project Hub is read-only. Your repositories remain the source of truth.</p>
      </div>
    </main>
  );
}
