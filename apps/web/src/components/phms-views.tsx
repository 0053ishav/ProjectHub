import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return value.startsWith("#") ? value : null;
  }
}

function inline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|!?\[[^\]]+\]\([^)]+\))/g;
  return text.split(pattern).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={index}>{part.slice(2, -2)}</del>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = part.match(/^!?\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      return href ? <a key={index} href={href} rel="noreferrer" target="_blank">{link[1]}</a> : <span key={index}>{link[1]}</span>;
    }
    return part;
  });
}

export function MarkdownContent({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const nodes: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let listOrdered = false;
  let code: string[] | null = null;
  let codeLanguage = "";

  const flushParagraph = () => {
    if (paragraph.length) nodes.push(<p key={nodes.length}>{inline(paragraph.join(" "))}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    const items = list.map((item, index) => <li key={index}>{inline(item)}</li>);
    nodes.push(listOrdered ? <ol key={nodes.length}>{items}</ol> : <ul key={nodes.length}>{items}</ul>);
    list = [];
  };

  for (const line of lines) {
    const fence = line.match(/^\s{0,3}(```+|~~~+)(.*)$/);
    if (code) {
      if (fence) {
        nodes.push(<pre key={nodes.length}><code data-language={codeLanguage}>{code.join("\n")}</code></pre>);
        code = null;
        codeLanguage = "";
      } else code.push(line);
      continue;
    }
    if (fence) {
      flushParagraph(); flushList();
      code = [];
      codeLanguage = fence[2].trim();
      continue;
    }
    if (!line.trim()) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      flushParagraph(); flushList();
      const level = heading[1].length;
      const children = inline(heading[2]);
      nodes.push(level === 1 ? <h2 key={nodes.length}>{children}</h2> : level === 2 ? <h3 key={nodes.length}>{children}</h3> : <h4 key={nodes.length}>{children}</h4>);
      continue;
    }
    if (/^\s{0,3}(---+|\*\*\*+|___+)\s*$/.test(line)) {
      flushParagraph(); flushList(); nodes.push(<hr key={nodes.length}/>); continue;
    }
    const item = line.match(/^\s*(?:[-+*]|\d+[.)])\s+(.+)$/);
    if (item) {
      flushParagraph();
      const ordered = /^\s*\d/.test(line);
      if (list.length && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      list.push(item[1]);
      continue;
    }
    const quote = line.match(/^\s{0,3}>\s?(.*)$/);
    if (quote) {
      flushParagraph(); flushList();
      nodes.push(<blockquote key={nodes.length}>{inline(quote[1])}</blockquote>);
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  if (code) nodes.push(<pre key={nodes.length}><code data-language={codeLanguage}>{code.join("\n")}</code></pre>);
  flushParagraph(); flushList();
  return <div className="markdown-rendered">{nodes.length ? nodes : <p className="muted">This document is empty.</p>}</div>;
}

type Phase = { id: string; title: string; status: string; description?: string; start_date?: string; target_date?: string; outcomes?: string[] };
type Criterion = { id: string; description: string; status: string };
type Milestone = { id: string; title: string; status: string; target_date?: string; description?: string; goal?: string; deliverables?: string[]; exit_criteria?: Criterion[] };

function Status({ value }: { value: string }) {
  const variant = value === "completed" || value === "met"
    ? "success"
    : value === "blocked" || value === "not_met"
      ? "destructive"
      : value === "in_progress"
        ? "default"
        : "secondary";
  return <Badge className={"phms-status status-" + value} variant={variant}>{value.replaceAll("_", " ")}</Badge>;
}

export function RoadmapView({ data }: { data: { phases: Phase[] } }) {
  const phases = data.phases ?? [];
  return (
    <div className="roadmap-list">
      {phases.map((phase, index) => (
        <article className="roadmap-phase" key={phase.id}>
          <div className="roadmap-rail"><span>{String(index + 1).padStart(2, "0")}</span><i /></div>
          <Card className="roadmap-card">
            <div className="roadmap-card-top">
              <div><span className="phase-id">{phase.id}</span><h3>{phase.title}</h3></div>
              <Status value={phase.status} />
            </div>
            {phase.description ? <p>{phase.description}</p> : null}
            {phase.start_date || phase.target_date ? (
              <div className="phase-dates">
                {phase.start_date ? "Starts " + phase.start_date : ""}
                {phase.start_date && phase.target_date ? " · " : ""}
                {phase.target_date ? "Target " + phase.target_date : ""}
              </div>
            ) : null}
            {phase.outcomes?.length ? (
              <ul className="phase-outcomes">{phase.outcomes.map((outcome, i) => <li key={i}>{outcome}</li>)}</ul>
            ) : null}
          </Card>
        </article>
      ))}
    </div>
  );
}

export function MilestonesView({ data }: { data: { milestones: Milestone[] } }) {
  const milestones = data.milestones ?? [];
  return (
    <div className="milestone-list">
      {milestones.map((milestone) => (
        <Card className="milestone-card" key={milestone.id}>
          <div className="milestone-heading">
            <div><span className="phase-id">{milestone.id}</span><h3>{milestone.title}</h3></div>
            <Status value={milestone.status} />
          </div>
          {milestone.goal ? <p className="milestone-goal">{milestone.goal}</p> : null}
          {milestone.description ? <p>{milestone.description}</p> : null}
          {milestone.target_date ? <div className="phase-dates">Target {milestone.target_date}</div> : null}
          {milestone.deliverables?.length ? (
            <div className="milestone-subsection"><h4>Deliverables</h4><ul>{milestone.deliverables.map((item, i) => <li key={i}>{item}</li>)}</ul></div>
          ) : null}
          {milestone.exit_criteria?.length ? (
            <div className="milestone-subsection">
              <h4>Exit criteria</h4>
              <ul className="criteria-list">
                {milestone.exit_criteria.map((item) => (
                  <li key={item.id}>
                    <span className={"criteria-mark criteria-" + item.status}>{item.status === "met" ? "✓" : item.status === "not_met" ? "!" : "·"}</span>
                    <span>{item.description}</span>
                    <Status value={item.status} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
