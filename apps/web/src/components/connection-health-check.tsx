"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LoaderCircle, RefreshCw } from "lucide-react";

export function ConnectionHealthCheck({ installationId }: { installationId: number }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  async function check() {
    setBusy(true); setResult(""); setError("");
    try {
      const response = await fetch("/api/github/connections/" + installationId + "/check", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "GitHub access check failed.");
      setResult(payload.accessibleRepositories + " repositories accessible · checked " + new Date(payload.checkedAt).toLocaleTimeString());
    } catch (reason) { setError(reason instanceof Error ? reason.message : "GitHub access check failed."); }
    finally { setBusy(false); }
  }
  return <div className="connection-health-check"><Button type="button" size="sm" variant="outline" onClick={check} disabled={busy}>{busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Check access</Button>{result ? <small role="status">{result}</small> : null}{error ? <small role="alert" className="account-form-error">{error}</small> : null}</div>;
}
