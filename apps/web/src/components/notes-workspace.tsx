"use client";

import { useEffect, useMemo, useState } from "react";
import type { Block } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import Link from "next/link";
import { Copy, Download, FilePlus2, MoreHorizontal, Pin, Search, Trash2, Pencil } from "lucide-react";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { ProjectSnapshot } from "@/lib/project-workspace";

type Note = { id: string; title: string; content: string; document: Block[] | null; pinned: boolean; created_at: string; updated_at: string };
type Props = {
  scope: "workspace" | "project";
  initialNotes: Note[];
  repositoryId?: number;
  projectName?: string;
  repository?: { repository_id: number; full_name: string; default_branch: string; is_private: boolean };
  snapshot?: ProjectSnapshot | null;
  projects?: { repositoryId: number; name: string; fullName: string }[];
  userLabel?: string;
  email?: string | null;
};

function BlockEditor({ note, theme, onChange }: { note: Note; theme: "light" | "dark"; onChange: (document: Block[], markdown: string) => void }) {
  const editor = useCreateBlockNote(
    { initialContent: note.document?.length ? note.document : undefined },
    [note.id],
  );

  useEffect(() => {
    if (!note.document?.length && note.content.trim()) {
      const blocks = editor.tryParseMarkdownToBlocks(note.content);
      if (blocks.length) editor.replaceBlocks(editor.document, blocks);
    }
  }, [editor, note.id]);

  return (
    <BlockNoteView
      editor={editor}
      theme={theme}
      onChange={(changedEditor) => onChange(changedEditor.document as Block[], changedEditor.blocksToMarkdownLossy())}
    />
  );
}

function downloadMarkdown(filename: string, markdown: string) {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.toLowerCase().endsWith(".md") ? filename : filename + ".md";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NotesWorkspace(props: Props) {
  const { scope, repositoryId, initialNotes } = props;
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState(initialNotes[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState(initialNotes[0]?.title ?? "");
  const [content, setContent] = useState(initialNotes[0]?.content ?? "");
  const [blocks, setBlocks] = useState<Block[] | null>(initialNotes[0]?.document ?? null);
  const [draftNoteId, setDraftNoteId] = useState(initialNotes[0]?.id ?? "");
  const [openMenuId, setOpenMenuId] = useState("");
  const [status, setStatus] = useState("Saved");
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const active = notes.find((note) => note.id === activeId) ?? null;
  const endpoint = "/api/notes";
  const params = scope === "project" ? "&repositoryId=" + repositoryId : "";
  const visible = useMemo(
    () => notes.filter((note) => (note.title + " " + note.content).toLowerCase().includes(query.toLowerCase())),
    [notes, query],
  );

  useEffect(() => {
    const root = document.documentElement;
    const update = () => setTheme(root.dataset.theme === "light" ? "light" : "dark");
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active) {
      setDraftNoteId("");
      setTitle("");
      setContent("");
      setBlocks(null);
      return;
    }
    setDraftNoteId(active.id);
    setTitle(active.title);
    setContent(active.content);
    setBlocks(active.document);
    setStatus("Saved");
    setError("");
  }, [activeId]);

  useEffect(() => {
    if (!active || draftNoteId !== active.id) return;
    const sameDocument = JSON.stringify(blocks) === JSON.stringify(active.document);
    if (title === active.title && content === active.content && sameDocument) return;

    setStatus("Saving…");
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            scope, repositoryId, id: active.id,
            title: title.trim() || "Untitled note",
            content,
            document: blocks ?? undefined,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Save failed");
        setNotes((items) => items.map((item) => item.id === active.id ? result.note : item));
        setStatus("Saved");
        setError("");
      } catch (cause) {
        if (controller.signal.aborted) return;
        setStatus("Not saved");
        setError(cause instanceof Error ? cause.message : "Save failed");
      }
    }, 750);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [title, content, blocks, draftNoteId, activeId, scope, repositoryId]);

  async function createNote() {
    setError("");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope, repositoryId, title: "Untitled note", content: "" }),
    });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not create note."); return; }
    setNotes((items) => [result.note, ...items]);
    setActiveId(result.note.id);
  }

  async function duplicateNote(note: Note) {
    setOpenMenuId("");
    setError("");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope,
        repositoryId,
        title: ((note.id === activeId ? title : note.title) || "Untitled note") + " (copy)",
        content: note.id === activeId ? content : note.content,
        document: note.id === activeId ? blocks : note.document,
      }),
    });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not duplicate note."); return; }
    setNotes((items) => [result.note, ...items]);
    setActiveId(result.note.id);
  }

  function renameNote(note: Note) {
    setOpenMenuId("");
    const nextTitle = window.prompt("Rename note", note.title);
    if (nextTitle === null) return;
    const trimmed = nextTitle.trim();
    if (!trimmed || trimmed.length > 160) {
      setError("Note title must be between 1 and 160 characters.");
      return;
    }
    setError("");
    if (note.id === activeId) {
      setDraftNoteId(note.id);
      setTitle(trimmed);
      return;
    }
    void (async () => {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, repositoryId, id: note.id, title: trimmed }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "Could not rename note."); return; }
      setNotes((items) => items.map((item) => item.id === note.id ? result.note : item));
    })();
  }

  async function removeNote(note: Note) {
    setOpenMenuId("");
    if (!window.confirm("Delete “" + note.title + "”? This cannot be undone.")) return;
    const response = await fetch(endpoint + "?scope=" + scope + "&id=" + note.id + (scope === "project" ? params : ""), { method: "DELETE" });
    if (!response.ok) { setError("Could not delete note."); return; }
    const remaining = notes.filter((item) => item.id !== note.id);
    setNotes(remaining);
    setActiveId(remaining[0]?.id ?? "");
  }

  async function togglePin(note: Note) {
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope, repositoryId, id: note.id, pinned: !note.pinned }),
    });
    const result = await response.json();
    if (response.ok) setNotes((items) => items.map((item) => item.id === note.id ? result.note : item));
  }

  const editor = (
    <div className="notes-workspace">
      <header className="notes-heading">
        <div>
          <span className="eyebrow">{scope === "project" ? "PROJECT KNOWLEDGE" : "PERSONAL WORKSPACE"}</span>
          <h1>{scope === "project" ? "Project notes" : "Workspace notes"}</h1>
          <p>{scope === "project" ? "Private working notes attached to " + (props.projectName ?? "this project") + "." : "A private space for ideas, decisions and things to remember."}</p>
        </div>
        <button className="button button-primary" onClick={createNote}><FilePlus2 size={15}/> New note</button>
      </header>
      <div className="notes-layout">
        <aside className="notes-list-panel">
          <label className="notes-search"><Search size={14}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes"/></label>
          <div className="notes-list">
            {visible.map((note) => (
              <div key={note.id} className={"notes-list-row" + (note.id === activeId ? " active" : "")}>
                <button className={"notes-list-item" + (note.id === activeId ? " active" : "")} onClick={() => { setActiveId(note.id); setOpenMenuId(""); }}>
                  <span className="notes-list-title">{note.pinned ? <Pin size={11}/> : null}{note.title}</span>
                  <small>{new Date(note.updated_at).toLocaleDateString()} · {note.content.trim() ? note.content.trim().slice(0, 64) : "No content yet"}</small>
                </button>
                <div className="notes-list-actions">
                  <button className="icon-button notes-more-button" aria-label={"Actions for " + note.title} title="Note actions" aria-haspopup="menu" aria-expanded={openMenuId === note.id} onClick={() => setOpenMenuId((current) => current === note.id ? "" : note.id)}><MoreHorizontal size={17}/></button>
                  {openMenuId === note.id ? (
                    <div className="notes-actions-menu" role="menu">
                      <button role="menuitem" onClick={() => renameNote(note)}><Pencil size={14}/> Rename</button>
                      <button role="menuitem" onClick={() => void duplicateNote(note)}><Copy size={14}/> Duplicate</button>
                      <button role="menuitem" onClick={() => { setOpenMenuId(""); void togglePin(note); }}><Pin size={14}/> {note.pinned ? "Unpin" : "Pin"}</button>
                      <button role="menuitem" className="danger" onClick={() => void removeNote(note)}><Trash2 size={14}/> Delete</button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {!visible.length ? <div className="notes-list-empty">{query ? "No matching notes." : "No notes yet. Create your first one."}</div> : null}
          </div>
        </aside>
        <section className="notes-editor-panel">
          {active ? (
            <>
              <div className="notes-editor-top">
                <input aria-label="Note title" value={title} onChange={(event) => { setDraftNoteId(active.id); setTitle(event.target.value); }} maxLength={160}/>
                <div>
                  <span className={"notes-save-status" + (status === "Not saved" ? " error" : "")}>{status}</span>
                  <button className="icon-button" title="Export Markdown" onClick={() => downloadMarkdown(title || "note", content)}><Download size={15}/></button>
                  <button className="icon-button" title={active.pinned ? "Unpin note" : "Pin note"} onClick={() => togglePin(active)}><Pin size={15}/></button>
                  <button className="icon-button danger" title="Delete note" onClick={() => removeNote(active)}><Trash2 size={15}/></button>
                </div>
              </div>
              <div className="notes-block-editor" key={active.id}>
                <BlockEditor
                  note={active}
                  theme={theme}
                  onChange={(nextDocument, markdown) => {
                    setDraftNoteId(active.id);
                    setBlocks(nextDocument);
                    setContent(markdown);
                  }}
                />
              </div>
              <div className="notes-editor-footer"><span>Block editor · slash commands · drag blocks</span><span>{content.length.toLocaleString()} characters</span></div>
            </>
          ) : (
            <div className="notes-empty-state"><FilePlus2 size={24}/><strong>Select a note or create a new one</strong><span>Notes are private to your account and never written to GitHub.</span><button className="button button-secondary" onClick={createNote}>Create note</button></div>
          )}
          {error ? <p className="notes-error" role="alert">{error}</p> : null}
        </section>
      </div>
    </div>
  );

  if (scope === "project" && props.repository) {
    return <ProjectWorkspaceLayout repository={props.repository} snapshot={props.snapshot ?? null} projects={props.projects ?? []} userLabel={props.userLabel ?? "Signed in"} email={props.email ?? undefined} activeSection="notes">{editor}</ProjectWorkspaceLayout>;
  }
  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={{ email: props.email, user_metadata: { full_name: props.userLabel } }} active="notes" projects={props.projects ?? []}/>
        <section className="workspace-main">
          <header className="workspace-topbar"><SidebarTrigger/><ProjectSwitcher projects={(props.projects ?? []).map((project) => ({ repositoryId: project.repositoryId, name: project.name, fullName: project.fullName }))}/><div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span>/</span><strong>Notes</strong></div><ThemeToggle/></header>
          <div className="workspace-content">{editor}</div>
        </section>
      </main>
    </SidebarProvider>
  );
}
