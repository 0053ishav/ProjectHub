"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, LoaderCircle } from "lucide-react";

export function AccountDataExport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/account/export", { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error ?? "Your export could not be prepared.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "project-hub-data-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      URL.revokeObjectURL(url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Your export could not be prepared."); }
    finally { setBusy(false); }
  }
  return <div className="account-export-control"><Button type="button" variant="outline" size="sm" onClick={download} disabled={busy}>{busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Download className="size-3.5" />} Export my data</Button>{error ? <span role="alert" className="account-form-error">{error}</span> : null}</div>;
}
