"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { ArrowDownToLine, Copy, FilePlus2, MousePointer2, Pencil, Square, Circle, ArrowUpRight, Type, Trash2 } from "lucide-react";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

type Element = { id: string; stroke?: string; type: "draw" | "rect" | "ellipse" | "arrow" | "text"; x: number; y: number; w: number; h: number; points?: [number, number][]; text?: string };
type Scene = { elements: Element[]; appState?: { viewBackgroundColor?: string } };
type Board = { id: string; title: string; repository_id: number | null; scene: Scene; updated_at: string };
type Project = { repository_id: number; full_name: string };
const emptyScene: Scene = { elements: [], appState: { viewBackgroundColor: "#ffffff" } };
const colors = ["#20242b", "#2563eb", "#16a34a", "#e87928", "#dc4776"];

export function WhiteboardWorkspace({ initialBoards, projects, user }: { initialBoards: Board[]; projects: Project[]; user?: { email?: string | null; user_metadata?: { full_name?: string | null; name?: string | null; user_name?: string | null } | null } }) {
  const [boards, setBoards] = useState(initialBoards);
  const [activeId, setActiveId] = useState(initialBoards[0]?.id ?? "");
  const [tool, setTool] = useState<Element["type"] | "select">("draw");
  const [color, setColor] = useState(colors[0]);
  const [scene, setScene] = useState<Scene>(initialBoards[0]?.scene ?? emptyScene);
  const [title, setTitle] = useState(initialBoards[0]?.title ?? "");
  const [repositoryId, setRepositoryId] = useState<string>(initialBoards[0]?.repository_id?.toString() ?? "");
  const [saveState, setSaveState] = useState("Saved");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Element | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [dragOrigin, setDragOrigin] = useState<{ id: string; x: number; y: number; originX: number; originY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const active = boards.find((board) => board.id === activeId) ?? null;

  useEffect(() => {
    setSelectedId(""); setDragOrigin(null);
    if (!active) { setScene(emptyScene); setTitle(""); setRepositoryId(""); return; }
    setScene(active.scene ?? emptyScene); setTitle(active.title); setRepositoryId(active.repository_id?.toString() ?? ""); setSaveState("Saved");
  }, [activeId]);

  useEffect(() => {
    if (!active || (title === active.title && JSON.stringify(scene) === JSON.stringify(active.scene) && (repositoryId ? Number(repositoryId) : null) === active.repository_id)) return;
    setSaveState("Saving…");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/whiteboards", { method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: active.id, title: title.trim() || "Untitled board", scene, repositoryId: repositoryId ? Number(repositoryId) : null }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Save failed");
        setBoards((items) => items.map((item) => item.id === active.id ? result.board : item)); setSaveState("Saved"); setError("");
      } catch (cause) { setSaveState("Not saved"); setError(cause instanceof Error ? cause.message : "Save failed"); }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [scene, title, repositoryId, activeId]);

  async function createBoard(source?: Board) {
    const response = await fetch("/api/whiteboards", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: source ? source.title + " copy" : "Untitled board", repositoryId: source?.repository_id ?? null, scene: source?.scene ?? emptyScene }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not create board."); return; }
    setBoards((items) => [result.board, ...items]); setActiveId(result.board.id);
  }
  async function deleteBoard() {
    if (!active || !window.confirm("Delete “" + active.title + "”? This cannot be undone.")) return;
    const response = await fetch("/api/whiteboards?id=" + active.id, { method: "DELETE" });
    if (!response.ok) { setError("Could not delete board."); return; }
    const remaining = boards.filter((item) => item.id !== active.id); setBoards(remaining); setActiveId(remaining[0]?.id ?? "");
  }
  function point(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - bounds.left) * 1200 / bounds.width, (event.clientY - bounds.top) * 720 / bounds.height] as [number, number];
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    if (!active) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const [x, y] = point(event);
    if (tool === "select") {
      const found = [...scene.elements].reverse().find((element) => {
        const left = Math.min(element.x, element.x + element.w) - 8;
        const top = Math.min(element.y, element.y + element.h) - 8;
        const right = Math.max(element.x, element.x + element.w) + 8;
        const bottom = Math.max(element.y, element.y + element.h) + 8;
        return element.type === "draw" ? (element.points ?? []).some(([px, py]) => Math.hypot(px - x, py - y) < 14) : x >= left && x <= right && y >= top && y <= bottom;
      });
      setSelectedId(found?.id ?? "");
      if (found) setDragOrigin({ id: found.id, x, y, originX: found.x, originY: found.y });
      return;
    }
    if (tool === "text") {
      const value = window.prompt("Text for this object");
      if (value) setScene((current) => ({ ...current, elements: [...current.elements, { id: crypto.randomUUID(), type: "text", x, y, w: 0, h: 0, text: value }] }));
      return;
    }
    setDraft({ id: crypto.randomUUID(), stroke: color, type: tool, x, y, w: 0, h: 0, points: tool === "draw" ? [[x, y]] : undefined });
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const [x, y] = point(event);
    if (dragOrigin) {
      const dx = x - dragOrigin.x, dy = y - dragOrigin.y;
      setScene((current) => ({ ...current, elements: current.elements.map((element) => element.id !== dragOrigin.id ? element : { ...element, x: dragOrigin.originX + dx, y: dragOrigin.originY + dy, points: element.points?.map(([px, py]) => [px + dx, py + dy] as [number, number]) }) }));
      return;
    }
    if (!draft) return;
    setDraft((current) => current ? current.type === "draw"
      ? { ...current, points: [...(current.points ?? []), [x, y]] }
      : { ...current, w: x - current.x, h: y - current.y } : null);
  }
  function finish() {
    setDragOrigin(null);
    if (!draft) return;
    setScene((current) => ({ ...current, elements: [...current.elements, draft] })); setDraft(null);
  }
  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable) return;
      setScene((current) => ({ ...current, elements: current.elements.filter((element) => element.id !== selectedId) }));
      setSelectedId("");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId]);
  function exportScene(format: "excalidraw" | "svg" | "png") {
    if (!active) return;
    const markup = svgRef.current?.outerHTML ?? "";
    if (format === "png") {
      const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob); const image = new Image();
      image.onload = () => { const canvas = document.createElement("canvas"); canvas.width = 2400; canvas.height = 1440; const ctx = canvas.getContext("2d"); if (ctx) { ctx.fillStyle = "#fff"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(image,0,0,canvas.width,canvas.height); canvas.toBlob((png) => { if (png) { const a=document.createElement("a"); a.href=URL.createObjectURL(png); a.download=active.title+".png"; a.click(); URL.revokeObjectURL(a.href); } }); } URL.revokeObjectURL(url); };
      image.src = url; return;
    }
    const exportedElements = scene.elements.map((element) => {
      const x = element.type === "draw" && element.points?.length ? Math.min(...element.points.map((point) => point[0])) : Math.min(element.x, element.x + element.w);
      const y = element.type === "draw" && element.points?.length ? Math.min(...element.points.map((point) => point[1])) : Math.min(element.y, element.y + element.h);
      const width = element.type === "draw" && element.points?.length ? Math.max(...element.points.map((point) => point[0])) - x : Math.abs(element.w);
      const height = element.type === "draw" && element.points?.length ? Math.max(...element.points.map((point) => point[1])) - y : Math.abs(element.h);
      const common = { id: element.id.replaceAll("-", "").slice(0, 20), x, y, width, height, angle: 0, strokeColor: element.stroke ?? "#20242b", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, groupIds: [], frameId: null, roundness: { type: 3 }, seed: Math.floor(Math.random() * 2147483647), version: 1, versionNonce: Math.floor(Math.random() * 2147483647), isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false };
      if (element.type === "draw") return { ...common, type: "freedraw", points: (element.points ?? []).map(([px, py]) => [px - x, py - y]), pressures: [], simulatePressure: false, lastCommittedPoint: null };
      if (element.type === "rect") return { ...common, type: "rectangle" };
      if (element.type === "ellipse") return { ...common, type: "ellipse" };
      if (element.type === "arrow") return { ...common, type: "arrow", points: [[0, 0], [element.w, element.h]], startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: "arrow" };
      return { ...common, type: "text", width: Math.max(120, (element.text ?? "").length * 12), height: 28, fontSize: 20, fontFamily: 1, text: element.text ?? "", rawText: element.text ?? "", textAlign: "left", verticalAlign: "top", baseline: 18, containerId: null, originalText: element.text ?? "", lineHeight: 1.25 };
    });
    const data = format === "svg" ? markup : JSON.stringify({ type: "excalidraw", version: 2, source: "https://project-hub.app", elements: exportedElements, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2);
    const blob = new Blob([data], { type: format === "svg" ? "image/svg+xml" : "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = active.title + (format === "svg" ? ".svg" : ".excalidraw"); a.click(); URL.revokeObjectURL(url);
  }
  const tools = [{ id: "select", label: "Select", Icon: MousePointer2 }, { id: "draw", label: "Freehand", Icon: Pencil }, { id: "rect", label: "Rectangle", Icon: Square }, { id: "ellipse", label: "Ellipse", Icon: Circle }, { id: "arrow", label: "Arrow", Icon: ArrowUpRight }, { id: "text", label: "Text", Icon: Type }] as const;
  const renderElement = (element: Element, key: string) => {
    const x = Math.min(element.x, element.x + element.w), y = Math.min(element.y, element.y + element.h), w = Math.abs(element.w), h = Math.abs(element.h);
    if (element.type === "rect") return <rect key={key} x={x} y={y} width={w || 1} height={h || 1} rx="8" fill="none" stroke={element.stroke ?? color} strokeWidth="2.5"/>;
    if (element.type === "ellipse") return <ellipse key={key} cx={element.x + element.w / 2} cy={element.y + element.h / 2} rx={Math.max(w / 2, 1)} ry={Math.max(h / 2, 1)} fill="none" stroke={element.stroke ?? color} strokeWidth="2.5"/>;
    if (element.type === "arrow") return <g key={key} stroke={element.stroke ?? color} strokeWidth="2.5" fill="none"><path d={`M ${element.x} ${element.y} L ${element.x + element.w} ${element.y + element.h}`}/><path d={`M ${element.x + element.w - 12} ${element.y + element.h - 2} L ${element.x + element.w} ${element.y + element.h} L ${element.x + element.w - 2} ${element.y + element.h - 12}`}/></g>;
    if (element.type === "text") return <text key={key} x={element.x} y={element.y} fill={element.stroke ?? color} fontSize="22">{element.text}</text>;
    return <polyline key={key} points={(element.points ?? []).map(([px,py]) => px+","+py).join(" ")} fill="none" stroke={element.stroke ?? color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>;
  };

  return <SidebarProvider><main className="workspace-shell"><WorkspaceSidebar user={user ?? {}} active="whiteboard" projects={projects.map((project) => ({ repositoryId: project.repository_id, name: project.full_name, fullName: project.full_name }))}/><section className="workspace-main"><header className="workspace-topbar"><SidebarTrigger/><div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span>/</span><strong>Whiteboard</strong></div><ThemeToggle/></header>
    <div className="whiteboard-page"><header className="whiteboard-heading"><div><span className="eyebrow">VISUAL THINKING SPACE</span><h1>Whiteboard</h1><p>Sketch flows, map ideas and connect concepts. Boards are private to your account.</p></div><button className="button button-primary" onClick={() => createBoard()}><FilePlus2 size={15}/> New board</button></header>
      <div className="whiteboard-layout"><aside className="whiteboard-list"><strong>Your boards</strong>{boards.map((board) => <button key={board.id} onClick={() => setActiveId(board.id)} className={"whiteboard-list-item"+(activeId===board.id?" active":"")}><span>{board.title}</span><small>{board.repository_id ? projects.find((p)=>p.repository_id===board.repository_id)?.full_name ?? "Project linked" : "Workspace board"}</small></button>)}{!boards.length?<p>No boards yet.</p>:null}</aside>
      <section className="whiteboard-editor">{active ? <>
        <div className="whiteboard-editor-heading"><input aria-label="Board title" value={title} onChange={(e)=>setTitle(e.target.value)}/><div><span>{saveState}</span><select aria-label="Link to project" value={repositoryId} onChange={(e)=>setRepositoryId(e.target.value)}><option value="">Workspace board</option>{projects.map((p)=><option key={p.repository_id} value={p.repository_id}>{p.full_name}</option>)}</select><button className="icon-button" title="Duplicate board" onClick={()=>createBoard(active)}><Copy size={15}/></button><button className="icon-button danger" title="Delete board" onClick={deleteBoard}><Trash2 size={15}/></button><div className="whiteboard-export"><button className="icon-button" title="Export" onClick={()=>exportScene("excalidraw")}><ArrowDownToLine size={15}/></button><div><button onClick={()=>exportScene("png")}>PNG</button><button onClick={()=>exportScene("svg")}>SVG</button><button onClick={()=>exportScene("excalidraw")}>.excalidraw</button></div></div></div></div>
        <div className="whiteboard-tools">{tools.map(({id,label,Icon})=><button key={id} title={label} aria-pressed={tool===id} className={tool===id?"active":""} onClick={()=>setTool(id)}><Icon size={16}/><span>{label}</span></button>)}<span className="whiteboard-tool-divider"/>{colors.map((value)=><button key={value} aria-label={"Color "+value} aria-pressed={color===value} className={"whiteboard-color"+(color===value?" active":"")} style={{background:value}} onClick={()=>setColor(value)}/>)}</div>
        <div className="whiteboard-canvas-wrap"><svg ref={svgRef} className="whiteboard-canvas" viewBox="0 0 1200 720" role="img" aria-label="Whiteboard drawing canvas" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}><defs><pattern id="board-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#9aa2ad" opacity=".3"/></pattern></defs><rect width="1200" height="720" fill="#fff"/><rect width="1200" height="720" fill="url(#board-grid)"/>{scene.elements.map((element)=>renderElement(element,element.id))}{scene.elements.filter((element)=>element.id===selectedId).map((element)=><rect key="selection" x={Math.min(element.x,element.x+element.w)-7} y={Math.min(element.y,element.y+element.h)-7} width={Math.max(14,Math.abs(element.w)+14)} height={Math.max(14,Math.abs(element.h)+14)} fill="none" stroke="#2563eb" strokeDasharray="6 4" strokeWidth="1.5" pointerEvents="none"/>)}{draft?renderElement(draft,"draft"):null}</svg></div>
        <div className="whiteboard-footer"><span>Autosaves as you work</span><span>{scene.elements.length} objects · {tool==="draw"?"Freehand selected":tool+" selected"}</span></div>
      </> : <div className="notes-empty-state"><FilePlus2 size={25}/><strong>Create a board to start sketching</strong><span>Draw, add shapes, arrows and text. Export your work at any time.</span><button className="button button-primary" onClick={()=>createBoard()}>Create board</button></div>}</section></div>{error?<p className="notes-error">{error}</p>:null}</div>
  </section></main></SidebarProvider>;
}
