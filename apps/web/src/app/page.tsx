import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  return (
    <main className="landing-shell">
      <nav className="landing-nav"><Link href="/" className="brand">project<span>hub</span></Link><Link className="text-button" href={data.user ? "/dashboard" : "/login"}>{data.user ? "Open workspace →" : "Sign in →"}</Link></nav>
      <section className="hero">
        <div className="eyebrow">THE PROJECT WORKSPACE FOR BUILDERS</div>
        <h1>All your projects.<br /><span>One clear view.</span></h1>
        <p>Project Hub turns PHMS project documentation across GitHub repositories into one structured, readable workspace. Your repositories stay the source of truth.</p>
        <div className="hero-actions"><Link className="button button-primary" href={data.user ? "/dashboard" : "/login"}>{data.user ? "Open your workspace" : "Get started with GitHub"} <span aria-hidden="true">→</span></Link><a className="text-button" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer">Explore PHMS ↗</a></div>
        <div className="hero-footnote"><span className="dot" /> Read-only by design <span className="dot" /> PHMS-powered <span className="dot" /> GitHub-native</div>
      </section>
      <section className="feature-strip">
        <div><span className="feature-number">01</span><h3>Connect repositories</h3><p>Authorize a GitHub App installation and choose the repositories you want to follow.</p></div>
        <div><span className="feature-number">02</span><h3>Understand projects</h3><p>PHMS structures manifests, roadmaps, milestones, and project documentation.</p></div>
        <div><span className="feature-number">03</span><h3>Stay in control</h3><p>GitHub remains authoritative. Project Hub reads and presents; it never writes to your repos.</p></div>
      </section>
      <footer className="landing-footer"><span>PROJECT HUB</span><span>Built on PHMS 0.1</span></footer>
    </main>
  );
}
