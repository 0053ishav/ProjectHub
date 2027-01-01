"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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

type DiscoveryResult = {
  repositoryId: number;
  ok: boolean;
  projectName?: string;
  message?: string;
};

export function RepositoryPicker({
  installationId,
  onboarding = false,
}: {
  installationId: number;
  onboarding?: boolean;
}) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [discoveryFailures, setDiscoveryFailures] = useState<DiscoveryResult[]>([]);
  const [completed, setCompleted] = useState(false);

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
    setCompleted(false);
    setNotice(null);
    setDiscoveryFailures([]);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setCompleted(false);
    setNotice(null);
    setDiscoveryFailures([]);
    setSelected(allSelected ? new Set() : new Set(repositories.map((item) => item.id)));
  }

  function finishWithoutRepositories() {
    // The installation is already persisted by the GitHub callback. Do not submit
    // an empty repository selection here: that would delete existing selections.
    setError(null);
    setNotice("GitHub is connected. You can select repositories later from Connections.");
    setCompleted(true);
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    setDiscoveryFailures([]);
    setCompleted(false);
    try {
      const response = await fetch("/api/github/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installationId, repositoryIds: [...selected] }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not save repository selection.");
      const results = payload.discovery as DiscoveryResult[];
      const failed = results.filter((item) => !item.ok);
      const loaded = results.length - failed.length;
      setDiscoveryFailures(failed);
      setNotice(
        selected.size === 0
          ? "Repository selection cleared. Cached snapshots for deselected repositories were removed."
          : failed.length
            ? `Saved ${payload.saved} repositories. ${loaded} PHMS snapshots loaded; ${failed.length} need attention. Your GitHub connection and repository selections are saved.`
            : `Saved ${payload.saved} repositories. All ${loaded} PHMS snapshots loaded successfully.`,
      );
      setRepositories((items) => items.map((item) => ({ ...item, selected: selected.has(item.id) })));
      setCompleted(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save repository selection.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Loading repositories from GitHub…</p>;
  if (error && repositories.length === 0) {
    return (
      <div className="panel">
        <p className="notice error">{error}</p>
        <Button asChild variant="secondary"><Link href="/dashboard/connections">Return to connections</Link></Button>
      </div>
    );
  }

  return (
    <Card className="panel">
      <div className="panel-heading">
        <div>
          <h2>{onboarding ? "Select repositories to integrate" : "Choose repositories"}</h2>
          <p className="muted">
            {onboarding
              ? "Select one or more repositories. You can change this selection later from Connections or Repositories."
              : "Only repositories available to this GitHub App installation are shown."}
          </p>
        </div>
        <span className="count">{selectedCount} selected</span>
      </div>
      {error ? <p className="notice error">{error}</p> : null}
      {notice ? <p className={`notice ${discoveryFailures.length ? "error" : "success"}`} role="status">{notice}</p> : null}
      {discoveryFailures.length ? (
        <div className="empty-state">
          <h3>Some repositories need attention</h3>
          <p className="muted">The repositories remain connected. Check their root PHMS manifest and required documents, then retry discovery from the project.</p>
          <ul>
            {discoveryFailures.map((item) => (
              <li key={item.repositoryId}>{repositories.find((repository) => repository.id === item.repositoryId)?.fullName ?? item.repositoryId}: {item.message ?? "Snapshot discovery failed."}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {visibleRepositories.length === 0 ? (
        <div className="empty-state">
          <h3>No repositories available</h3>
          <p className="muted">Grant this GitHub App access to repositories, then reload. You can also finish setup with this connection and select repositories later.</p>
          {onboarding ? <Button className="button button-primary" onClick={finishWithoutRepositories}>Finish without repositories</Button> : null}
        </div>
      ) : (
        <>
          <div className="repo-toolbar">
            <Button variant="ghost" size="sm" className="text-button" onClick={toggleAll}>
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
      {onboarding && completed ? (
        <div className="panel-footer">
          <span className="muted small">Setup is complete. You can manage these repositories any time.</span>
          <Button asChild className="button button-primary"><Link href="/dashboard">Continue to workspace</Link></Button>
        </div>
      ) : null}
      {onboarding && selectedCount === 0 && !completed && visibleRepositories.length > 0 ? (
        <p className="muted small">No repositories selected. Saving this selection will remove any previously selected repositories from this installation.</p>
      ) : null}
    </Card>
  );
}
