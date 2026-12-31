"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoaderCircle, Save } from "lucide-react";

type Props = { displayName: string; email: string };

export function AccountProfileForm({ displayName, email }: Props) {
  const [name, setName] = useState(displayName);
  const [address, setAddress] = useState(email);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/account/profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: name, email: address }), cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Profile could not be saved.");
      setMessage(payload.message ?? "Profile saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Profile could not be saved.");
    } finally { setBusy(false); }
  }

  return <form className="account-profile-form" onSubmit={submit}>
    <label>Display name<Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoComplete="name" /></label>
    <label>Email address<Input type="email" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={254} autoComplete="email" /></label>
    <p className="workspace-settings-note">Changing your email starts Supabase's email verification flow. You may need to confirm the change from your current and new inboxes.</p>
    <div className="account-profile-form-footer"><Button type="submit" size="sm" disabled={busy || !name.trim()}>{busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save profile</Button>{message ? <span role="status" className="account-form-success">{message}</span> : null}{error ? <span role="alert" className="account-form-error">{error}</span> : null}</div>
  </form>;
}
