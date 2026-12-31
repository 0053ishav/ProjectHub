"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { LoaderCircle, Trash2 } from "lucide-react";

type Repository = { repository_id: number; full_name: string };
export function RepositoryBulkRemove({ repositories }: { repositories: Repository[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!repositories.length) return null;
  const allSelected = selected.length === repositories.length;
  function toggle(id: number, checked: boolean) {
    setSelected((current) => checked ? [...current, id] : current.filter((value) => value !== id));
  }
  async function remove() {
    if (!selected.length || !window.confirm("Remove " + selected.length + " selected repositories from Project Hub? Their cached snapshots will also be deleted. GitHub repositories will not be changed.")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/github/repositories/bulk", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryIds: selected }), cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Repositories could not be removed.");
      setSelected([]); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Repositories could not be removed."); }
    finally { setBusy(false); }
  }
  return <section className="repository-bulk-panel">
    <div className="repository-bulk-heading"><div><strong>Bulk actions</strong><small>Select repositories to remove several at once.</small></div><Button type="button" variant="outline" size="sm" onClick={() => setSelected(allSelected ? [] : repositories.map((item) => item.repository_id))}>{allSelected ? "Clear selection" : "Select all"}</Button></div>
    <div className="repository-bulk-list">{repositories.map((item) => <label key={item.repository_id}><Checkbox checked={selected.includes(item.repository_id)} onCheckedChange={(checked) => toggle(item.repository_id, checked === true)} /><span>{item.full_name}</span></label>)}</div>
    <div className="repository-bulk-footer"><span>{selected.length} selected</span><Button type="button" variant="destructive" size="sm" disabled={!selected.length || busy} onClick={remove}>{busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Remove selected</Button></div>
    {error ? <p className="account-form-error" role="alert">{error}</p> : null}
  </section>;
}
