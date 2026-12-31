"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FilePlus2, Pin, Search, Trash2 } from "lucide-react";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

type Note = { id: string; title: string; content: string; pinned: boolean; created_at: string; updated_at: string };
type Props = {
  scope: "workspace" | "project";
  initialNotes: Note[];
  repositoryId?: number;
  projectName?: string;
  repository?: { repository_id: number; full_name: string; default_branch: string; is_private: boolean };
  snapshot?: any;
  projects?: { repositoryId: number; name: string; fullName: string }[];
  userLabel?: string;
  email?: string | null;
};

export function NotesWorkspace(props: Props) {
  const { scope, repositoryId, initialNotes } = props;
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState(initialNotes[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState(initialNotes[0]?.title ?? "");
  const [content, setContent] = useState(initialNotes[0]?.content ?? "");
  const [status, setStatus] = useState("Saved");
  const [error, setError] = useState("");
  const active = notes.find((note) => note.id === activeId) ?? null;
  const endpoint = "/api/notes";
  const params = scope === "project" ? "&repositoryId=" + repositoryId : "";
  const visible = useMemo(() => notes.filter((note) => (note.title + " " + note.content).toLowerCase().includes(query.toLowerCase())), [notes, query]);

  useEffect(() => {
    if (!active) { setTitle(""); setContent(""); return; }
    setTitle(active.title); setContent(active.content); setStatus("Saved"); setError("");
  }, [activeId]);

  useEffect(() => {
    if (!active || (title === active.title && content === active.content)) return;
    setStatus("Saving…");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope, repositoryId, id: active.id, title: title.trim() || "Untitled note", content }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Save failed");
        setNotes((items) => items.map((item) => item.id === active.id ? result.note : item));
        setStatus("Saved"); setError("");
      } catch (cause) { setStatus("Not saved"); setError(cause instanceof Error ? cause.message : "Save failed"); }
    }, 850);
    return () => window.clearTimeout(timer);
  }, [title, content, activeId, scope, repositoryId]);

  async function createNote() {
    setError("");
    const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope, repositoryId, title: "Untitled note", content: "" }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not create note."); return; }
    setNotes((items) => [result.note, ...items]); setActiveId(result.note.id);
  }
  async function removeNote(note: Note) {
    if (!window.confirm("Delete “" + note.title + "”? This cannot be undone.")) return;
    const response = await fetch(endpoint + "?scope=" + scope + "&id=" + note.id + (scope === "project" ? params : ""), { method: "DELETE" });
    if (!response.ok) { setError("Could not delete note."); return; }
    const remaining = notes.filter((item) => item.id !== note.id);
    setNotes(remaining); setActiveId(remaining[0]?.id ?? "");
  }
  async function togglePin(note: Note) {
    const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope, repositoryId, id: note.id, pinned: !note.pinned }) });
    const result = await response.json();
    if (response.ok) setNotes((items) => items.map((item) => item.id === note.id ? result.note : item));
  }
  function format(prefix: string, suffix = "") {
    const textarea = document.getElementById("note-editor") as HTMLTextAreaElement | null;
    if (!textarea) return;
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    const selected = content.slice(start, end) || "text";
    const next = content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length); });
  }
  const editor = (
    <div className="notes-workspace">
      <header className="notes-heading"><div><span className="eyebrow">{scope === "project" ? "PROJECT KNOWLEDGE" : "PERSONAL WORKSPACE"}</span><h1>{scope === "project" ? "Project notes" : "Workspace notes"}</h1><p>{scope === "project" ? "Private working notes attached to " + (props.projectName ?? "this project") + "." : "A private space for ideas, decisions and things to remember."}</p></div><button className="button button-primary" onClick={createNote}><FilePlus2 size={15}/> New note</button></header>
      <div className="notes-layout">
        <aside className="notes-list-panel">
          <label className="notes-search"><Search size={14}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes"/></label>
          <div className="notes-list">
            {visible.map((note) => <button key={note.id} className={"notes-list-item" + (note.id === activeId ? " active" : "")} onClick={() => setActiveId(note.id)}>
              <span className="notes-list-title">{note.pinned ? <Pin size={11}/> : null}{note.title}</span><small>{new Date(note.updated_at).toLocaleDateString()} · {note.content.trim() ? note.content.trim().slice(0, 64) : "No content yet"}</small>
            </button>)}
            {!visible.length ? <div className="notes-list-empty">{query ? "No matching notes." : "No notes yet. Create your first one."}</div> : null}
          </div>
        </aside>
        <section className="notes-editor-panel">
          {active ? <>
            <div className="notes-editor-top"><input aria-label="Note title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160}/><div><span className={"notes-save-status" + (status === "Not saved" ? " error" : "")}>{status}</span><button className="icon-button" title={active.pinned ? "Unpin note" : "Pin note"} onClick={() => togglePin(active)}><Pin size={15}/></button><button className="icon-button danger" title="Delete note" onClick={() => removeNote(active)}><Trash2 size={15}/></button></div></div>
            <div className="notes-toolbar" aria-label="Formatting">
              <button onClick={() => format("# ")} title="Heading">H1</button><button onClick={() => format("## ")} title="Subheading">H2</button><button onClick={() => format("**", "**")} title="Bold"><b>B</b></button><button onClick={() => format("*", "*")} title="Italic"><i>I</i></button><button onClick={() => format("- ")} title="Bullet list">• List</button><button onClick={() => format("- [ ] ")} title="Checklist">☐ Task</button><button onClick={() => format("> ")} title="Quote">Quote</button><button onClick={() => format("`", "`")} title="Inline code">Code</button>
            </div>
            <textarea id="note-editor" className="notes-editor" value={content} onChange={(event) => setContent(event.target.value)} placeholder="Start writing… Markdown is supported for headings, lists, checklists, links and code." spellCheck/>
            <div className="notes-editor-footer"><span>Markdown supported</span><span>{content.length.toLocaleString()} characters</span></div>
          </> : <div className="notes-empty-state"><FilePlus2 size={24}/><strong>Select a note or create a new one</strong><span>Notes are private to your account and never written to GitHub.</span><button className="button button-secondary" onClick={createNote}>Create note</button></div>}
          {error ? <p className="notes-error" role="alert">{error}</p> : null}
        </section>
      </div>
    </div>
  );

  if (scope === "project" && props.repository) return <ProjectWorkspaceLayout repository={props.repository} snapshot={props.snapshot ?? null} projects={props.projects ?? []} userLabel={props.userLabel ?? "Signed in"} email={props.email ?? undefined} activeSection="notes">{editor}</ProjectWorkspaceLayout>;
  return <SidebarProvider><main className="workspace-shell"><WorkspaceSidebar user={{ email: props.email, user_metadata: { full_name: props.userLabel } }} active="notes" projects={props.projects ?? []}/><section className="workspace-main"><header className="workspace-topbar"><SidebarTrigger/><div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span>/</span><strong>Notes</strong></div><ThemeToggle/></header><div className="workspace-content">{editor}</div></section></main></SidebarProvider>;
}
