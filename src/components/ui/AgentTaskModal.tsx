"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, RunnerTask } from "@/lib/agents/execution-types";

type TaskIdentity = Pick<AgentRecord, "id" | "name" | "roleId" | "workstationId">;
type Props = { agent: AgentRecord; workspace: string; connected: boolean; state: ExecutionState; busy: boolean; busyAgentName: string; task: RunnerTask | null; events: ExecutionEvent[]; error: string; token: string; onToken: (value: string) => void; onConnect: () => void; onDisconnect: () => void; onRun: (prompt: string, identity: TaskIdentity) => void; onCancel: () => void; onClose: () => void };
const isActive = (state: ExecutionState) => state === "Queued" || state === "Running";

function eventDetail(event: ExecutionEvent) {
  const item = event.item && typeof event.item === "object" ? event.item as Record<string, unknown> : null;
  const detail = item?.command ?? item?.text ?? item?.output ?? event.message ?? item?.status;
  return typeof detail === "string" ? detail : "";
}

export default function AgentTaskModal({ agent, workspace, connected, state, busy, busyAgentName, task, events, error, token, onToken, onConnect, onDisconnect, onRun, onCancel, onClose }: Props) {
  const [prompt, setPrompt] = useState("");
  const role = AGENT_ROLE_REGISTRY[agent.roleId];
  const submit = (event: FormEvent) => { event.preventDefault(); onRun(prompt, agent); };

  return <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#020711]/90 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="agent-task-title" className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-cyan-300/25 bg-[#081321] text-slate-100 shadow-[0_28px_100px_#000b]">
      <header className="flex items-start justify-between border-b border-white/10 px-5 py-4"><div><span className="text-[10px] uppercase tracking-[.18em] text-cyan-200">Local Codex | explicit tasks only</span><h2 id="agent-task-title" className="mt-2 text-xl font-bold">{agent.name}</h2><p className="text-sm" style={{ color: role.signatureColor }}>{role.displayName}</p><p className="mt-1 text-[10px] text-slate-400">Workstation {agent.workstationId}</p></div><button onClick={onClose} className="rounded-lg border border-white/10 px-3 py-2 text-slate-300" aria-label="Close task terminal">x</button></header>
      <div className="space-y-3 border-b border-white/10 px-5 py-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-3"><span>Runner: <b className={connected ? "text-emerald-300" : "text-amber-200"}>{connected ? state : "Disconnected"}</b></span><span>Workspace: <b className="text-slate-200">{workspace || "Unavailable"}</b></span><span>Execution: <b className="text-cyan-100">{state}</b></span></div>
        {!connected ? <div className="flex gap-2"><input type="password" autoComplete="off" value={token} onChange={(event) => onToken(event.target.value)} placeholder="Paste local runner pairing token" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#07111e] px-3 py-2 text-xs"/><button onClick={onConnect} disabled={!token.trim()} className="rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-4 text-cyan-100 disabled:opacity-40">Connect</button></div> : <button onClick={onDisconnect} disabled={busy} className="text-[10px] text-slate-400 hover:text-white disabled:opacity-40">Disconnect local runner</button>}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div className="rounded-lg border border-white/10 bg-white/[.03] p-3"><div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Specialist instructions</div><p className="mt-1 text-xs leading-5 text-slate-300">{role.description} Tasks run read-only; each request includes the registered agent name, role, and workstation.</p></div>
        {busy && <div role="status" className="rounded-lg border border-amber-300/20 bg-amber-300/[.05] p-3 text-xs text-amber-100">Runner busy: {busyAgentName} is executing a task. This agent can start a task when that run finishes.</div>}
        <form onSubmit={submit}><label htmlFor="codex-task" className="text-xs font-semibold text-slate-200">Task prompt</label><textarea id="codex-task" maxLength={4000} rows={4} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Describe a specific task for this agent..." className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-[#07111e] p-3 text-sm outline-none focus:border-cyan-300/50"/><div className="mt-2 flex items-center justify-between"><span className="text-[10px] text-slate-500">Read-only sandbox | no file edits</span>{task && isActive(task.state) && task.agentId === agent.id ? <button type="button" onClick={onCancel} className="rounded-lg border border-rose-300/30 px-4 py-2 text-xs text-rose-200">Cancel task</button> : <button disabled={!connected || busy || !prompt.trim()} className="rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-40">{busy ? `Busy: ${busyAgentName}` : "Run task"}</button>}</div></form>
        {error && <div role="alert" className="rounded-lg border border-rose-300/20 bg-rose-400/[.06] p-3 text-xs text-rose-200">{error}</div>}
        {task?.final && <section className="rounded-xl border border-emerald-300/20 bg-emerald-300/[.04] p-4"><div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold text-emerald-200">Final response | {task.agentName} | {task.workstationId}</h3>{task.state !== "Completed" && <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">{task.state}</span>}</div><div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-5 text-slate-200">{renderMarkdown(task.final)}</div></section>}
        {task?.error && <section role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[.04] p-3"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-rose-200">{task.state === "Blocked" ? "Execution blocked" : "Execution error"}</h3><pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/20 p-2 font-mono text-[10px] leading-4 text-rose-100">{task.error}</pre></section>}
        {task && <details className="rounded-xl border border-white/10 bg-[#050d17]"><summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-400">Technical events ({events.length})</summary><div className="max-h-36 overflow-auto border-t border-white/10 p-3 font-mono text-[10px] leading-5">{events.map((item, index) => <div key={`${index}-${item.type}`} className="break-words text-slate-300"><span className="text-cyan-300">{item.type}</span>{eventDetail(item) && <span>: {eventDetail(item)}</span>}</div>)}{events.length === 0 && <span className="text-slate-500">No execution events received.</span>}</div></details>}
      </div>
      <footer className="border-t border-white/10 px-5 py-3 text-[10px] leading-4 text-slate-500">Execution is local to this browser session. Write access is disabled. Output is sanitized before display.</footer>
    </section>
  </div>;
}

export function renderMarkdown(source: string): ReactNode {
  const lines = source.split(/\r?\n/); const blocks: ReactNode[] = []; let list: ReactNode[] = [];
  const inline = (text: string) => text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => part.startsWith("`") && part.endsWith("`") ? <code key={index} className="rounded bg-black/30 px-1 text-cyan-100">{part.slice(1, -1)}</code> : part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : part.startsWith("*") && part.endsWith("*") ? <em key={index}>{part.slice(1, -1)}</em> : part);
  const flush = () => { if (list.length) { blocks.push(<ul key={`list-${blocks.length}`} className="my-2 list-disc space-y-1 pl-5">{list}</ul>); list = []; } };
  lines.forEach((line, index) => { const bullet = line.match(/^\s*[-*]\s+(.+)/); if (bullet) { list.push(<li key={index}>{inline(bullet[1])}</li>); return; } flush(); const heading = line.match(/^(#{1,3})\s+(.+)/); blocks.push(heading ? <h4 key={index} className="mt-3 font-semibold text-white">{inline(heading[2])}</h4> : line ? <p key={index} className="my-1">{inline(line)}</p> : <div key={index} className="h-2"/>); }); flush(); return blocks;
}
