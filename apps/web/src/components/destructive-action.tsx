"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LoaderCircle, LogOut, Trash2 } from "lucide-react";

type Props = {
  endpoint: string;
  method?: "DELETE" | "POST";
  body?: Record<string, unknown>;
  label: string;
  confirmTitle: string;
  confirmMessage: string;
  confirmationText?: string;
  successMessage?: string;
  redirectTo?: string;
  variant?: "outline" | "destructive" | "ghost";
  size?: "default" | "sm";
  icon?: "trash" | "logout";
};

export function DestructiveAction({
  endpoint,
  method = "DELETE",
  body,
  label,
  confirmTitle,
  confirmMessage,
  confirmationText,
  successMessage = "The item was removed.",
  redirectTo,
  variant = "outline",
  size = "sm",
  icon = "trash",
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    if (!window.confirm(confirmTitle + "\n\n" + confirmMessage)) return;
    if (confirmationText) {
      const typed = window.prompt('Type "' + confirmationText + '" to continue.');
      if (typed !== confirmationText) return;
    }

    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "The action could not be completed.");
      if (redirectTo) {
        router.replace(redirectTo);
        router.refresh();
      } else {
        if (successMessage) window.alert(successMessage);
        router.refresh();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="destructive-action">
      <Button type="button" size={size} variant={variant} onClick={run} disabled={busy} className="cursor-pointer disabled:cursor-not-allowed">
        {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : icon === "logout" ? <LogOut className="size-3.5" aria-hidden="true" /> : <Trash2 className="size-3.5" aria-hidden="true" />}
        {busy ? "Removing…" : label}
      </Button>
      {error ? <span className="destructive-action-error" role="alert">{error}</span> : null}
    </span>
  );
}
