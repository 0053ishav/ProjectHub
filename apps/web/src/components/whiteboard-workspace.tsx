"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import Link from "next/link";
import { ArrowDownToLine, Copy, FilePlus2, Maximize2, Minimize2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const Excalidraw = dynamic(
  () => import("@excalidraw/excalidraw").then((module) => module.Excalidraw),
  { ssr: false, loading: () => <div className="excalidraw-loading">Loading Excalidraw canvas…</div> },
);

type ExcalidrawProps = ComponentProps<typeof Excalidraw>;
type ExcalidrawOnChange = NonNullable<ExcalidrawProps["onChange"]>;

type Scene = Record<string, unknown> & { type?: string; elements?: unknown[]; appState?: Record<string, unknown>; files?: Record<string, unknown> };
type Board = { id: string; title: string; repository_id: number | null; scene: Scene; updated_at: string };
type Project = { repository_id: number; full_name: string };
const emptyScene: Scene = { type: "excalidraw", version: 2, source: "project-hub", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} };

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function WhiteboardWorkspace({ initialBoards, projects, user }: {
  initialBoards: Board[];
  projects: Project[];
  user?: { email?: string | null; user_metadata?: { full_name?: string | null; name?: string | null; user_name?: string | null } | null };
}) {
  const [boards, setBoards] = useState(initialBoards);
  const [activeId, setActiveId] = useState(initialBoards[0]?.id ?? "");
  const [sceneBoardId, setSceneBoardId] = useState(initialBoards[0]?.id ?? "");
  const [title, setTitle] = useState(initialBoards[0]?.title ?? "");
  const [repositoryId, setRepositoryId] = useState(initialBoards[0]?.repository_id?.toString() ?? "");
  const [scene, setScene] = useState<Scene>(initialBoards[0]?.scene?.type === "excalidraw" ? initialBoards[0].scene : emptyScene);
  const [saveState, setSaveState] = useState("Saved");
  const [sceneDirty, setSceneDirty] = useState(false);
  const initializedRef = useRef(false);
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [openMenuBoardId, setOpenMenuBoardId] = useState<string | null>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const canvasShellRef = useRef<HTMLElement | null>(null);
  const active = boards.find((board) => board.id === activeId) ?? null;
  const linkedProject = useMemo(() => projects.find((project) => project.repository_id.toString() === repositoryId), [projects, repositoryId]);
  // Keep initialData referentially stable. Recreating it on each onChange-driven
  // parent render can make Excalidraw re-apply its initial state in a render loop.
  const excalidrawInitialData = useMemo(() => {
    const source = active?.scene?.type === "excalidraw" ? active.scene : emptyScene;
    return {
      ...source,
      appState: { ...(source.appState ?? {}), collaborators: new Map() },
    };
  }, [active?.id, active?.scene]);

  // Excalidraw expects stable callback identities. Recreating these on every
  // parent render can make its internal effects repeatedly emit scene changes.
  const handleExcalidrawAPI = useCallback<NonNullable<ExcalidrawProps["excalidrawAPI"]>>((api) => {
    apiRef.current = api;
    if (api) window.setTimeout(() => { initializedRef.current = true; }, 0);
  }, []);

  const handleExcalidrawChange = useCallback<ExcalidrawOnChange>((elements, appState, files) => {
    if (!initializedRef.current) return;
    // Collaborators are runtime-only Map data; never persist them as JSON.
    const { collaborators: _collaborators, ...persistedAppState } = appState;
    const serialized = JSON.stringify({ type: "excalidraw", version: 2, source: "project-hub", elements, appState: persistedAppState, files });
    setScene(JSON.parse(serialized) as Scene);
    setSceneDirty(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => setTheme(root.dataset.theme === "light" ? "light" : "dark");
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === canvasShellRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  async function toggleCanvasFullscreen() {
    const shell = canvasShellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement === shell) {
        await document.exitFullscreen();
      } else {
        await shell.requestFullscreen();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not toggle fullscreen.");
    }
  }

  useEffect(() => {
    if (!active) {
      setSceneBoardId("");
      setTitle("");
      setRepositoryId("");
      setScene(emptyScene);
      apiRef.current = null;
      initializedRef.current = false;
      setSceneDirty(false);
      return;
    }
    setSceneBoardId(active.id);
    setTitle(active.title);
    setRepositoryId(active.repository_id?.toString() ?? "");
    setScene(active.scene?.type === "excalidraw" ? active.scene : emptyScene);
    apiRef.current = null;
    initializedRef.current = false;
    setSceneDirty(false);
    setSaveState("Saved");
    setError("");
  }, [activeId]);

  useEffect(() => {
    if (!active || sceneBoardId !== active.id) return;
    const nextRepositoryId = repositoryId ? Number(repositoryId) : null;
    const isLegacyScene = active.scene?.type !== "excalidraw";
    if (isLegacyScene && !sceneDirty && title === active.title && nextRepositoryId === active.repository_id) return;
    if (!isLegacyScene && title === active.title && nextRepositoryId === active.repository_id && JSON.stringify(scene) === JSON.stringify(active.scene)) return;
    const sceneToSave = isLegacyScene && !sceneDirty ? active.scene : scene;
    setSaveState("Saving…");
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/whiteboards", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ id: active.id, title: title.trim() || "Untitled board", scene: sceneToSave, repositoryId: nextRepositoryId }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Save failed");
        setBoards((items) => items.map((item) => item.id === active.id ? result.board : item));
        setSaveState("Saved");
        setSceneDirty(false);
        setError("");
      } catch (cause) {
        if (controller.signal.aborted) return;
        setSaveState("Not saved");
        setError(cause instanceof Error ? cause.message : "Save failed");
      }
    }, 1100);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [title, repositoryId, scene, activeId, sceneBoardId, sceneDirty]);

  async function createBoard(source?: Board) {
    const response = await fetch("/api/whiteboards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: source ? source.title + " copy" : "Untitled board",
        repositoryId: source?.repository_id ?? null,
        scene: source?.scene?.type === "excalidraw" ? source.scene : emptyScene,
      }),
    });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not create board."); return; }
    setBoards((items) => [result.board, ...items]);
    setActiveId(result.board.id);
  }

  async function deleteBoard(board: Board | null = active) {
    if (!board || !window.confirm("Delete “" + board.title + "”? This cannot be undone.")) return;
    const response = await fetch("/api/whiteboards?id=" + encodeURIComponent(board.id), { method: "DELETE" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setError(result.error ?? "Could not delete board."); return; }
    const remaining = boards.filter((item) => item.id !== board.id);
    setBoards(remaining);
    if (activeId === board.id) setActiveId(remaining[0]?.id ?? "");
    setOpenMenuBoardId(null);
  }

  async function renameBoard(board: Board) {
    const nextTitle = window.prompt("Rename board", board.title)?.trim();
    if (!nextTitle || nextTitle === board.title) {
      setOpenMenuBoardId(null);
      return;
    }
    // Let the active editor's autosave persist the title so unsaved drawing
    // changes are never overwritten by a stale board snapshot.
    if (activeId === board.id) {
      setTitle(nextTitle);
      setOpenMenuBoardId(null);
      return;
    }
    try {
      const response = await fetch("/api/whiteboards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: board.id,
          title: nextTitle,
          scene: board.scene,
          repositoryId: board.repository_id,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not rename board.");
      setBoards((items) => items.map((item) => item.id === board.id ? result.board : item));
      if (activeId === board.id) setTitle(nextTitle);
      setOpenMenuBoardId(null);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not rename board.");
    }
  }

  async function exportBoard(format: "png" | "svg" | "excalidraw") {
    const { exportToBlob, exportToSvg, serializeAsJSON } = await import("@excalidraw/excalidraw");
    const api = apiRef.current;
    if (!api) { setError("The board is still loading."); return; }
    try {
      const data = { elements: api.getSceneElements(), appState: { ...api.getAppState(), exportWithDarkMode: false, exportBackground: true, exportEmbedScene: true, viewBackgroundColor: "#ffffff" }, files: api.getFiles() };
      if (format === "excalidraw") {
        const json = serializeAsJSON(data.elements, data.appState, data.files, "local");
        downloadBlob(new Blob([json], { type: "application/json" }), (title || "whiteboard") + ".excalidraw");
        return;
      }
      if (format === "png") {
        const blob = await exportToBlob({ ...data, mimeType: "image/png", exportPadding: 16 });
        downloadBlob(blob, (title || "whiteboard") + ".png");
        return;
      }
      const svg = await exportToSvg({ ...data, exportPadding: 16 });
      const markup = new XMLSerializer().serializeToString(svg);
      downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), (title || "whiteboard") + ".svg");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export failed.");
    }
  }

  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={user ?? {}} active="whiteboard" projects={projects.map((project) => ({ repositoryId: project.repository_id, name: project.full_name, fullName: project.full_name }))}/>
        <section className="workspace-main">
          <header className="workspace-topbar"><SidebarTrigger/><ProjectSwitcher projects={projects.map((project) => ({ repositoryId: project.repository_id, name: project.full_name, fullName: project.full_name }))}/><div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span>/</span><strong>Whiteboard</strong></div><ThemeToggle/></header>
          <div className="workspace-content">
            <div className="whiteboard-workspace">
              <header className="whiteboard-heading">
                <div><span className="eyebrow">VISUAL THINKING SPACE</span><h1>Whiteboard</h1><p>Full Excalidraw canvas. Boards are private to your account.</p></div>
                <button className="button button-primary" onClick={() => createBoard()}><FilePlus2 size={15}/> New board</button>
              </header>
              <div className="whiteboard-layout">
                <aside className="whiteboard-list">
                  <strong>Your boards</strong>
                  {boards.map((board) => (
                    <div key={board.id} className={"whiteboard-list-row" + (activeId === board.id ? " active" : "")}>
                      <button onClick={() => { setActiveId(board.id); setOpenMenuBoardId(null); }} className="whiteboard-list-item" aria-current={activeId === board.id ? "true" : undefined}>
                        <span>{board.title}</span>
                        <small>{board.repository_id ? projects.find((project) => project.repository_id === board.repository_id)?.full_name ?? "Project linked" : "Workspace board"}</small>
                      </button>
                      <div className="whiteboard-list-menu-wrap">
                        <button
                          className="whiteboard-more-button"
                          type="button"
                          title={"More actions for " + board.title}
                          aria-label={"More actions for " + board.title}
                          aria-haspopup="menu"
                          aria-expanded={openMenuBoardId === board.id}
                          onClick={() => setOpenMenuBoardId((current) => current === board.id ? null : board.id)}
                        ><MoreHorizontal size={16}/></button>
                        {openMenuBoardId === board.id ? (
                          <div className="whiteboard-board-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => void renameBoard(board)}><Pencil size={13}/>Rename</button>
                            <button type="button" role="menuitem" onClick={() => { setOpenMenuBoardId(null); void createBoard(board); }}><Copy size={13}/>Duplicate</button>
                            <button type="button" role="menuitem" className="danger" onClick={() => void deleteBoard(board)}><Trash2 size={13}/>Delete</button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  {!boards.length ? <p>No boards yet.</p> : null}
                </aside>
                <section ref={canvasShellRef} className="whiteboard-editor">
                  {active ? (
                    <>
                      <div className="whiteboard-editor-heading">
                        <input aria-label="Board title" value={title} onChange={(event) => setTitle(event.target.value)}/>
                        <div>
                          <span className={"whiteboard-save-status" + (saveState === "Not saved" ? " error" : "")}>{saveState}</span>
                          <select aria-label="Link to project" value={repositoryId} onChange={(event) => setRepositoryId(event.target.value)}>
                            <option value="">Workspace board</option>
                            {projects.map((project) => <option key={project.repository_id} value={project.repository_id}>{project.full_name}</option>)}
                          </select>
                          <button className="icon-button" title={isFullscreen ? "Exit fullscreen" : "Fullscreen"} aria-label={isFullscreen ? "Exit whiteboard fullscreen" : "Open whiteboard fullscreen"} onClick={() => void toggleCanvasFullscreen()}>{isFullscreen ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}</button>
                          <button className="icon-button" title="Duplicate board" onClick={() => createBoard(active)}><Copy size={15}/></button>
                          <button className="icon-button danger" title="Delete board" onClick={() => void deleteBoard(active)}><Trash2 size={15}/></button>
                          <div className="whiteboard-export">
                            <button className="icon-button" title="Export" onClick={() => void exportBoard("excalidraw")}><ArrowDownToLine size={15}/></button>
                            <div>
                              <button onClick={() => void exportBoard("png")}>PNG</button>
                              <button onClick={() => void exportBoard("svg")}>SVG</button>
                              <button onClick={() => void exportBoard("excalidraw")}>.excalidraw</button>
                            </div>
                          </div>
                        </div>
                      </div>
                      {active.scene?.type !== "excalidraw" ? <p className="whiteboard-migration-notice">This board was created by the earlier Project Hub canvas prototype. It will be converted to a fresh native Excalidraw board when you make your first change.</p> : null}
                      <div className="excalidraw-canvas-shell" key={active.id}>
                        <Excalidraw
                          key={active.id}
                          theme={theme}
                          name={title || "Project Hub whiteboard"}
                          initialData={excalidrawInitialData as never}
                          excalidrawAPI={handleExcalidrawAPI}
                          onChange={handleExcalidrawChange}
                          autoFocus
                        />
                      </div>
                      <div className="whiteboard-footer"><span>Autosaves · Native Excalidraw scene</span><span>{linkedProject?.full_name ?? "Workspace board"}</span></div>
                    </>
                  ) : (
                    <div className="notes-empty-state"><FilePlus2 size={25}/><strong>Create a board to start sketching</strong><span>Use Excalidraw's full drawing tools, shapes, arrows, images and text.</span><button className="button button-primary" onClick={() => createBoard()}>Create board</button></div>
                  )}
                </section>
              </div>
              {error ? <p className="notes-error" role="alert">{error}</p> : null}
            </div>
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
