"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoaderCircle, Monitor, RefreshCw, Smartphone, Trash2 } from "lucide-react";

type Session = { id: string; createdAt: string; lastActiveAt: string | null; userAgent: string | null; ipAddress: string | null; current: boolean };

function deviceLabel(value: string | null) {
  if (!value) return "Unknown device";
  if (/iphone|ipad|ipod/i.test(value)) return "Apple device";
  if (/android/i.test(value)) return "Android device";
  if (/windows/i.test(value)) return "Windows device";
  if (/macintosh|mac os/i.test(value)) return "Mac";
  if (/linux/i.test(value)) return "Linux device";
  return "Browser session";
}

export function AccountSessions() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/account/sessions/list", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Sessions could not be loaded.");
      setSessions(payload.sessions ?? []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Sessions could not be loaded."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function revoke(session: Session) {
    if (session.current || !window.confirm("Sign out this " + deviceLabel(session.userAgent) + "?")) return;
    setBusy(session.id); setError("");
    try {
      const response = await fetch("/api/account/sessions/" + session.id, { method: "DELETE", cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Session could not be revoked.");
      setSessions((current) => current.filter((item) => item.id !== session.id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Session could not be revoked."); }
    finally { setBusy(null); }
  }

  return <div className="account-sessions">
    <div className="account-sessions-heading"><div><strong>Active sessions</strong><small>Review signed-in devices and revoke sessions you no longer recognize.</small></div><Button type="button" size="sm" variant="outline" onClick={load} disabled={loading}><RefreshCw className="size-3.5" /> Refresh</Button></div>
    {loading ? <p className="workspace-settings-note">Loading active sessions…</p> : sessions.length ? <div className="account-session-list">{sessions.map((session) => <article key={session.id} className="account-session-row">
      <span className="account-session-icon">{/iphone|ipad|android/i.test(session.userAgent ?? "") ? <Smartphone /> : <Monitor />}</span>
      <span className="account-session-copy"><strong>{deviceLabel(session.userAgent)}{session.current ? " · This device" : ""}</strong><small>Signed in {new Date(session.createdAt).toLocaleString()}{session.lastActiveAt ? " · Last active " + new Date(session.lastActiveAt).toLocaleString() : ""}</small>{session.ipAddress ? <small>IP {session.ipAddress}</small> : null}</span>
      {session.current ? <span className="account-session-current">CURRENT</span> : <Button type="button" size="sm" variant="ghost" onClick={() => revoke(session)} disabled={busy === session.id}>{busy === session.id ? <LoaderCircle className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Revoke</Button>}
    </article>)}</div> : <p className="workspace-settings-note">No active sessions were returned.</p>}
    {error ? <p className="account-form-error" role="alert">{error}</p> : null}
  </div>;
}
