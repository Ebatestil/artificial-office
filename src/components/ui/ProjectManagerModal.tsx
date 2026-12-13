"use client";

import { useState, type FormEvent } from "react";
import { AGENT_ROLE_IDS, AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, ProjectRecord } from "@/lib/agents/execution-types";
import { renderMarkdown } from "./AgentTaskModal";

type Props = {
  agents: readonly AgentRecord[]; workspace: string; connected: boolean; state: ExecutionState;
  project: ProjectRecord | null; events: ExecutionEvent[]; error: string; token: string;
  onToken: (value: string) => void; onConnect: () => void; onDisconnect: () => void;
  onStart: (objective: string, team: readonly AgentRecord[]) => Promise<boolean>; onCancel: () => void; onClose: () => void;
};
const active = (state?: string) => state === "Queued" || state === "Running";
const labels: Record<string, string> = { "project-manager-plan": "Project Manager plan", "ui-ux-designer": "UI/UX Designer", "software-engineer": "Software Engineer", "security-engineer": "Security Engineer", tester: "Tester", "ai-engineer": "AI Engineer", "project-manager-report": "Project Manager report" };

export default function ProjectManagerModal({ agents, workspace, connected, state, project, events, error, token, onToken, onConnect, onDisconnect, onStart, onCancel, onClose }: Props) {
  const [objective, setObjective] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const byRole = new Map(agents.map((agent) => [agent.roleId, agent]));
  const teamReady = agents.length === 6 && AGENT_ROLE_IDS.every((role) => byRole.has(role));
  const running = active(project?.state);
  const activeTask = project?.tasks.find((task) => task.state === "Running");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSubmitting(true);
    try { if (teamReady) await onStart(objective, agents); } finally { setSubmitting(false); }
  };
  return <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-[#020711]/90 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="project-manager-title" className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-300/25 bg-[#081321] text-slate-100 shadow-[0_28px_100px_#000b]">
      <header className="flex items-start justify-between border-b border-white/10 px-5 py-4 sm:px-7"><div><span className="text-[10px] uppercase tracking-[.18em] text-cyan-200">Owner project terminal | local read-only</span><h2 id="project-manager-title" className="mt-2 text-xl font-bold">Project Manager</h2><p className="mt-1 text-xs text-slate-400">Your primary contact at Fries&apos;s Office</p></div><button onClick={onClose} aria-label="Close project terminal" className="rounded-lg border border-white/10 px-3 py-2 text-slate-300">×</button></header>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3 text-xs sm:px-7"><span>Runner: <b className={connected ? "text-emerald-300" : "text-amber-200"}>{connected ? state : "Disconnected"}</b></span><span>Workspace: <b className="text-slate-200">{workspace || "Unavailable"}</b></span>
        {!connected ? <div className="flex gap-2"><input type="password" autoComplete="off" value={token} onChange={(event) => onToken(event.target.value)} placeholder="Local runner pairing token" className="w-64 rounded-lg border border-white/10 bg-[#07111e] px-3 py-2 text-xs"/><button onClick={onConnect} disabled={!token.trim()} className="rounded-lg border border-cyan-300/30 px-3 text-cyan-100 disabled:opacity-40">Connect</button></div> : <button onClick={onDisconnect} disabled={running} className="text-[10px] text-slate-400 disabled:opacity-40">Disconnect</button>}
      </div>
      <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(300px,.9fr)]">
        <div className="space-y-4 border-b border-white/10 p-5 sm:p-7 lg:border-b-0 lg:border-r">
          <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[.04] p-4"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Team readiness</h3><span className={teamReady ? "text-xs text-emerald-300" : "text-xs text-amber-200"}>{teamReady ? "6 / 6 ready" : `${agents.length} / 6 registered`}</span></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{AGENT_ROLE_IDS.map((roleId) => { const role = AGENT_ROLE_REGISTRY[roleId]; const agent = byRole.get(roleId); return <div key={roleId} className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-2"><div className="text-[10px]" style={{ color: role.signatureColor }}>{role.displayName}</div><div className="mt-1 truncate text-[11px] text-slate-200">{agent?.name ?? "Not assigned"}</div></div>; })}</div>{!teamReady && <p className="mt-3 text-[10px] leading-4 text-amber-100/80">Register one agent for each specialist role before starting the full-team workflow. One agent is assigned to each regular workstation.</p>}</div>
          <form onSubmit={submit} className="space-y-3"><label htmlFor="project-objective" className="text-sm font-semibold">Project objective</label><textarea id="project-objective" maxLength={4000} rows={5} value={objective} onChange={(event) => setObjective(event.target.value)} placeholder="Describe the outcome you want the team to investigate..." className="w-full resize-y rounded-xl border border-white/10 bg-[#07111e] p-3 text-sm outline-none focus:border-cyan-300/50"/><div className="flex items-center justify-between gap-2"><span className="text-[10px] text-slate-500">Up to 4,000 characters | read-only analysis</span>{running ? <button type="button" onClick={onCancel} className="rounded-lg border border-rose-300/30 px-4 py-2 text-xs text-rose-200">Cancel project</button> : <button disabled={!connected || !teamReady || !objective.trim() || submitting} className="rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-40">{submitting ? "Starting…" : "Start full-team project"}</button>}</div></form>
          {error && <div role="alert" className="rounded-lg border border-rose-300/20 bg-rose-300/[.05] p-3 text-xs text-rose-100">{error}</div>}
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          {project ? <><div className="flex items-center justify-between gap-2"><div><div className="text-[10px] uppercase tracking-wider text-slate-500">Workflow</div><h3 className="mt-1 text-sm font-semibold">{project.state} · {labels[project.currentStage] ?? project.currentStage}</h3></div>{activeTask && <div className="text-right text-[10px] text-cyan-100">Active: {agents.find((agent) => agent.id === activeTask.agentId)?.name ?? "Registered agent"}</div>}</div>
            <ol className="space-y-2">{project.tasks.map((task, index) => { const role = AGENT_ROLE_REGISTRY[task.roleId as keyof typeof AGENT_ROLE_REGISTRY]; const agent = agents.find((item) => item.id === task.agentId); return <li key={`${task.id}-${index}`} className={`rounded-lg border p-3 ${task.state === "Running" ? "border-cyan-300/30 bg-cyan-300/[.05]" : "border-white/10 bg-white/[.02]"}`}><div className="flex items-center justify-between gap-2"><div className="text-xs font-medium" style={{ color: role?.signatureColor }}>{labels[task.stage] ?? task.stage}</div><span className="text-[10px] text-slate-400">{task.state}</span></div><div className="mt-1 text-[10px] text-slate-500">{agent?.name ?? "Agent"} · dependency count {task.dependencies.length}</div>{task.deliverable && <details className="mt-2"><summary className="cursor-pointer text-[10px] text-cyan-100">Specialist deliverable</summary><div className="mt-2 max-h-44 overflow-y-auto break-words text-xs leading-5 text-slate-300">{renderMarkdown(task.deliverable)}</div></details>}{task.error && <p className="mt-2 break-words text-[10px] text-rose-200">{task.error}</p>}</li>; })}</ol>
            {project.finalReport && <section className="rounded-xl border border-emerald-300/20 bg-emerald-300/[.04] p-4"><h3 className="mb-2 text-xs font-semibold text-emerald-200">Project Manager report for owner</h3><div className="max-h-72 overflow-y-auto break-words text-xs leading-5 text-slate-200">{renderMarkdown(project.finalReport)}</div></section>}
            <details className="rounded-xl border border-white/10 bg-[#050d17]"><summary className="cursor-pointer px-3 py-2 text-xs text-slate-400">Actual workflow events ({events.length})</summary><div className="max-h-40 space-y-1 overflow-y-auto border-t border-white/10 p-3 font-mono text-[10px]">{events.map((event, i) => <div key={`${i}-${event.type}`} className="break-words"><span className="text-cyan-200">{event.type}</span>{typeof event.agentId === "string" ? ` · ${agents.find((agent) => agent.id === event.agentId)?.name ?? event.agentId}` : ""}{typeof event.eventType === "string" ? ` · ${event.eventType}` : ""}</div>)}</div></details>
          </> : <div className="grid min-h-64 place-items-center rounded-xl border border-dashed border-white/10 text-center text-xs text-slate-500">Submit an objective to begin the Project Manager workflow.<br/>Closing this panel will not cancel an active project.</div>}
        </div>
      </div>
      <footer className="border-t border-white/10 px-5 py-3 text-[10px] text-slate-500 sm:px-7">All work is explicit, local, read-only, and limited to one Codex task at a time. Closing this terminal leaves an active workflow running.</footer>
    </section>
  </div>;
}
