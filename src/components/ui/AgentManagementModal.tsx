"use client";

import { useMemo, useState } from "react";
import AgentCreationForm from "./AgentCreationForm";
import AgentManagementList from "./AgentManagementList";
import { AGENT_ROLE_IDS, type AgentRoleId } from "@/lib/agent-roles";
import { AGENT_WORKSTATION_CAPACITY, AGENT_WORKSTATIONS, type WorkstationId } from "@/lib/game-config";
import { AgentRegistryError, type CreateAgentInput } from "@/lib/agents/agent-registry";
import type { useAgentRegistry } from "@/hooks/useAgentRegistry";
import type { ExecutionState } from "@/lib/agents/execution-types";

type Props={onClose:()=>void;registry:ReturnType<typeof useAgentRegistry>;executionStates:Record<string,ExecutionState>;onCreate:(input:CreateAgentInput)=>import("@/lib/agents/agent-registry").AgentRecord;onReassign:(id:string,workstation:WorkstationId)=>void;onRemove:(id:string)=>void};
type Tab="create"|"manage";
const errorText=(error:unknown)=>error instanceof AgentRegistryError?error.message:"Could not update the local agent registry.";

export default function AgentManagementModal({onClose,registry,executionStates,onCreate,onReassign,onRemove}:Props){
  const {agents,rename,storageError}=registry;
  const [tab,setTab]=useState<Tab>("create");
  const [role,setRole]=useState<AgentRoleId>(AGENT_ROLE_IDS[0]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [createError,setCreateError]=useState("");
  const [manageError,setManageError]=useState("");
  const capacity=AGENT_WORKSTATION_CAPACITY;
  const available=useMemo(()=>AGENT_WORKSTATIONS.filter((station)=>!agents.some((agent)=>agent.workstationId===station.id)),[agents]);
  const handleCreate=(input:CreateAgentInput)=>{
    try{const agent=onCreate(input);setSelectedId(agent.id);setCreateError("");setTab("manage");}
    catch(error){setCreateError(errorText(error));}
  };
  const onRename=(id:string,name:string)=>{try{rename(id,name);setManageError("");}catch(error){setManageError(errorText(error));}};
  const assign=(id:string,workstation:WorkstationId)=>{try{onReassign(id,workstation);setManageError("");}catch(error){setManageError(errorText(error));}};
  const removeAgent=(id:string)=>{try{onRemove(id);if(selectedId===id)setSelectedId(null);setManageError("");}catch(error){setManageError(errorText(error));}};

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020711]/90 p-3 sm:p-6" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section role="dialog" aria-modal="true" aria-labelledby="agent-terminal-title" className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-300/20 bg-[#081321] text-slate-100 shadow-[0_28px_100px_#000b]">
      <header className="flex items-start justify-between gap-4 border-b border-white/[.08] px-5 py-4 sm:px-7">
        <div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-cyan-300/30 bg-cyan-300/[.08] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[.17em] text-cyan-200">Local / Disconnected</span><span className="text-[9px] uppercase tracking-[.16em] text-slate-500">Agent Registry</span></div><h2 id="agent-terminal-title" className="mt-3 text-xl font-bold tracking-wide sm:text-2xl">AGENT MANAGEMENT TERMINAL</h2><p className="mt-1 text-sm text-slate-400">Fries&apos;s Office</p></div>
        <button type="button" autoFocus onClick={onClose} aria-label="Close agent management terminal" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-lg text-slate-300 hover:border-cyan-300/40 hover:text-white">×</button>
      </header>

      <div className="grid grid-cols-2 gap-px border-b border-white/[.08] bg-white/[.07] sm:grid-cols-4">
        {[{label:"Registered agents",value:agents.length},{label:"Occupied desks",value:agents.length},{label:"Available desks",value:available.length},{label:"Maximum capacity",value:capacity}].map((stat)=><div key={stat.label} className="bg-[#081321] px-4 py-3 sm:px-6"><div className="text-[9px] font-semibold uppercase tracking-[.15em] text-slate-500">{stat.label}</div><div className="mt-1 text-xl font-semibold text-cyan-100">{stat.value}</div></div>)}
      </div>

      <nav className="flex gap-2 px-5 pt-4 sm:px-7" aria-label="Agent terminal sections">
        {([ ["create","Create Agent"], ["manage","Manage Agents"] ] as const).map(([id,text])=><button key={id} type="button" onClick={()=>setTab(id)} aria-pressed={tab===id} className={`rounded-lg border px-4 py-2 text-xs font-semibold transition ${tab===id?"border-cyan-300/35 bg-cyan-300/10 text-cyan-100":"border-transparent text-slate-400 hover:text-slate-100"}`}>{text}</button>)}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-7 sm:py-5">
        {storageError&&<p role="status" className="mb-4 rounded-lg border border-amber-300/20 bg-amber-300/[.06] p-3 text-xs text-amber-100">Local storage is unavailable. Changes will last only until this terminal closes.</p>}
        {tab==="create"?<AgentCreationForm agents={agents} role={role} onRoleChange={setRole} onCreate={handleCreate} error={createError}/>:<AgentManagementList agents={agents} selectedId={selectedId} executionStates={executionStates} onSelect={setSelectedId} onRename={onRename} onReassign={assign} onRemove={removeAgent} error={manageError}/>}
      </div>
      <footer className="border-t border-white/[.08] px-5 py-3 text-[10px] leading-5 text-slate-500 sm:px-7">Assignments are saved locally. Execution remains disconnected; no agent tasks or AI activity are running. <span className="ml-2 text-cyan-200/70">Capacity excludes Fries&apos;s executive desk.</span></footer>
    </section>
  </div>;
}
