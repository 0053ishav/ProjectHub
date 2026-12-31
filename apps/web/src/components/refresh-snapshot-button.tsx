"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LoaderCircle, RefreshCw } from "lucide-react";

export function RefreshSnapshotButton({ repositoryId }: { repositoryId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function refresh() {
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/github/repositories/" + repositoryId + "/refresh", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Snapshot refresh failed.");
      setMessage("Snapshot refreshed at " + new Date(payload.fetchedAt).toLocaleTimeString() + ".");
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Snapshot refresh failed."); }
    finally { setBusy(false); }
  }
  return <div className="snapshot-refresh-control"><Button type="button" variant="outline" size="sm" onClick={refresh} disabled={busy}>{busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} {busy ? "Refreshing…" : "Refresh snapshot"}</Button>{message ? <span role="status">{message}</span> : null}{error ? <span role="alert" className="account-form-error">{error}</span> : null}</div>;
}
