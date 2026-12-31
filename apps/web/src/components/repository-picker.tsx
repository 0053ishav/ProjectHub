"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";

type Repository = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string | null;
  selected: boolean;
};

export function RepositoryPicker({ installationId }: { installationId: number }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/github/repositories?installationId=${installationId}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load repositories.");
        if (!active) return;
        const items = payload.repositories as Repository[];
        setRepositories(items);
        setSelected(new Set(items.filter((item) => item.selected).map((item) => item.id)));
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repositories.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [installationId]);

  const selectedCount = selected.size;
  const allSelected = repositories.length > 0 && selectedCount === repositories.length;

  const visibleRepositories = useMemo(() => repositories, [repositories]);

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/github/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installationId, repositoryIds: [...selected] }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not save repository selection.");
      const results = payload.discovery as { repositoryId: number; ok: boolean; projectName?: string; message?: string }[];
      const failed = results.filter((item) => !item.ok);
      const loaded = results.length - failed.length;
      setNotice(
        selected.size === 0
          ? "Repository selection cleared. Cached snapshots for deselected repositories were removed."
          : failed.length
            ? `Saved ${payload.saved} repositories. ${loaded} PHMS snapshots loaded; ${failed.length} need a valid root PROJECT_HUB.md manifest or another discovery fix.`
            : `Saved ${payload.saved} repositories. All ${loaded} PHMS snapshots loaded successfully.`,
      );
      setRepositories((items) => items.map((item) => ({ ...item, selected: selected.has(item.id) })));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save repository selection.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Loading repositories from GitHub…</p>;
  if (error && repositories.length === 0) return <p className="notice error">{error}</p>;

  return (
    <Card className="panel">
      <div className="panel-heading">
        <div>
          <h2>Choose repositories</h2>
          <p className="muted">Only repositories available to this GitHub App installation are shown.</p>
        </div>
        <span className="count">{selectedCount} selected</span>
      </div>
      {error ? <p className="notice error">{error}</p> : null}
      {notice ? (
        <div className="repository-save-success">
          <p className="notice success">{notice}</p>
          <Button asChild variant="outline" className="button button-secondary">
            <Link href="/dashboard/connections">← Back to connections</Link>
          </Button>
        </div>
      ) : null}
      {visibleRepositories.length === 0 ? (
        <div className="empty-state"><h3>No repositories available</h3><p className="muted">Grant this GitHub App access to repositories, then reload.</p></div>
      ) : (
        <>
          <div className="repo-toolbar">
            <Button variant="ghost" size="sm" className="text-button" onClick={() => setSelected(allSelected ? new Set() : new Set(repositories.map((item) => item.id)))}>
              {allSelected ? "Clear selection" : "Select all"}
            </Button>
            <span className="muted small">{repositories.length} accessible</span>
          </div>
          <div className="repo-list">
            {visibleRepositories.map((repository) => (
              <label className="repo-row" key={repository.id}>
                <Checkbox checked={selected.has(repository.id)} onCheckedChange={() => toggle(repository.id)} aria-label={"Select " + repository.fullName} />
                <span className="repo-symbol" aria-hidden="true">⌘</span>
                <span className="repo-details">
                  <strong>{repository.fullName}</strong>
                  <small>{repository.defaultBranch ? `Default branch: ${repository.defaultBranch}` : "No default branch"}</small>
                </span>
                <span className="repo-visibility">{repository.private ? "Private" : "Public"}</span>
              </label>
            ))}
          </div>
          <div className="panel-footer">
            <span className="muted small">Project Hub requests read-only repository access.</span>
            <Button className="button button-primary" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save selection"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
