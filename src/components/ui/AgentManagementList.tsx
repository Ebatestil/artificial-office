"use client";

import { useState, type FormEvent } from "react";
import { AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, type WorkstationId } from "@/lib/game-config";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionState } from "@/lib/agents/execution-types";
import AgentModelPreview from "./AgentModelPreview";

type Props={agents:readonly AgentRecord[];selectedId:string|null;executionStates:Record<string,ExecutionState>;onSelect:(id:string)=>void;onRename:(id:string,name:string)=>void;onReassign:(id:string,workstation:WorkstationId)=>void;onRemove:(id:string)=>void;error:string};
const label=(id:WorkstationId)=>id.replaceAll("-"," ").toUpperCase();
const monogram=(name:string)=>name.split(/\s+/).slice(0,2).map((part)=>part[0]).join("").toUpperCase();

function AgentRow({agent,selected,agents,executionState,onSelect,onRename,onReassign,onRemove}:{agent:AgentRecord;selected:boolean;agents:readonly AgentRecord[];executionState:ExecutionState;onSelect:()=>void;onRename:(name:string)=>void;onReassign:(workstation:WorkstationId)=>void;onRemove:()=>void}){
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState(agent.name);
  const [confirming,setConfirming]=useState(false);
  const role=AGENT_ROLE_REGISTRY[agent.roleId];
  const available=AGENT_WORKSTATIONS.filter((station)=>station.id===agent.workstationId||!agents.some((other)=>other.id!==agent.id&&other.workstationId===station.id));
  const submit=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();onRename(name);setEditing(false);};
  return <article className={`rounded-xl border p-3 transition ${selected?"border-cyan-300/45 bg-cyan-300/[.06]":"border-white/[.08] bg-white/[.025]"}`}>
    <div className="flex items-center gap-3">
      <button type="button" onClick={onSelect} aria-label={`Preview ${agent.name}`} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border text-sm font-bold" style={{color:role.signatureColor,borderColor:`${role.signatureColor}55`,backgroundColor:`${role.signatureColor}14`}}>{monogram(agent.name)}</button>
      <div className="min-w-0 flex-1"><button type="button" onClick={onSelect} className="truncate text-left text-sm font-semibold text-white">{agent.name}</button><div className="mt-0.5 text-[11px] text-slate-400">{role.displayName}</div></div>
      <span className={`rounded-full border px-2 py-1 text-[9px] font-semibold uppercase tracking-wider ${agent.lifecycleStatus==="Available"?"border-emerald-300/20 text-emerald-200":"border-cyan-300/20 text-cyan-200"}`}>{agent.lifecycleStatus}</span>
    </div>
    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
      <label className="flex items-center gap-2 text-[10px] text-slate-400">Workstation
        <select aria-label={`Workstation for ${agent.name}`} value={agent.workstationId} onChange={(event)=>onReassign(event.target.value as WorkstationId)} className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#07111e] px-2 py-1.5 text-[10px] text-slate-200">{available.map((station)=><option key={station.id} value={station.id}>{label(station.id)}</option>)}</select>
      </label>
      <span className="text-[9px] font-medium uppercase tracking-wider text-amber-200/80">Execution: {executionState}</span>
    </div>
    {editing&&<form onSubmit={submit} className="mt-3 flex gap-2"><input autoFocus maxLength={40} value={name} onChange={(event)=>setName(event.target.value)} aria-label={`Rename ${agent.name}`} className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#07111e] px-2 py-1.5 text-xs text-white"/><button className="rounded-md bg-cyan-300/15 px-3 text-[10px] text-cyan-100">Save</button><button type="button" onClick={()=>{setName(agent.name);setEditing(false);}} className="rounded-md px-2 text-[10px] text-slate-400">Cancel</button></form>}
    {!editing&&!confirming&&<div className="mt-2 flex gap-3"><button type="button" onClick={()=>setEditing(true)} className="text-[10px] text-cyan-200/80 hover:text-cyan-100">Rename</button><button type="button" onClick={()=>setConfirming(true)} className="text-[10px] text-rose-300/80 hover:text-rose-200">Remove</button></div>}
    {confirming&&<div className="mt-3 flex items-center justify-between rounded-lg border border-rose-300/20 bg-rose-300/[.06] p-2"><span className="text-[10px] text-rose-100">Remove agent and free workstation?</span><div className="flex gap-2"><button type="button" onClick={()=>{onRemove();setConfirming(false);}} className="rounded bg-rose-400/20 px-2 py-1 text-[10px] text-rose-100">Confirm</button><button type="button" onClick={()=>setConfirming(false)} className="px-2 py-1 text-[10px] text-slate-400">Cancel</button></div></div>}
  </article>;
}

export default function AgentManagementList({agents,selectedId,executionStates,onSelect,onRename,onReassign,onRemove,error}:Props){
  const selected=agents.find((agent)=>agent.id===selectedId)??agents[0];
  return <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
    <div className="space-y-2">
      {agents.length===0?<div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">No agents registered yet. Create an agent to assign a workstation.</div>:agents.map((agent)=><AgentRow key={agent.id} agent={agent} agents={agents} executionState={executionStates[agent.id]??"Disconnected"} selected={agent.id===selected?.id} onSelect={()=>onSelect(agent.id)} onRename={(name)=>onRename(agent.id,name)} onReassign={(workstation)=>onReassign(agent.id,workstation)} onRemove={()=>onRemove(agent.id)}/>)}
      {error&&<p role="alert" className="text-xs text-rose-300">{error}</p>}
    </div>
    <div className="rounded-2xl border border-white/10 bg-[#081522] p-4">
      {selected?<><div className="mb-2 text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Character preview</div><AgentModelPreview role={selected.roleId}/><h3 className="mt-3 text-lg font-semibold text-white">{selected.name}</h3><p className="text-xs" style={{color:AGENT_ROLE_REGISTRY[selected.roleId].signatureColor}}>{AGENT_ROLE_REGISTRY[selected.roleId].displayName} · {label(selected.workstationId)}</p><p className="mt-3 text-[10px] uppercase tracking-[.14em] text-slate-500">Registered locally · execution {executionStates[selected.id]??"Disconnected"}</p></>:<div className="grid h-56 place-items-center text-xs text-slate-500">Select an agent to preview.</div>}
    </div>
  </div>;
}
