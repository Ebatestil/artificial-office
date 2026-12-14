"use client";

import { useState, type FormEvent } from "react";
import { AGENT_ROLE_IDS, AGENT_ROLE_REGISTRY, type AgentRoleId } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, type WorkstationId } from "@/lib/game-config";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import { firstAvailableWorkstation } from "@/lib/agents/agent-registry";
import AgentModelPreview from "./AgentModelPreview";

type Props={agents:readonly AgentRecord[];role:AgentRoleId;onRoleChange:(role:AgentRoleId)=>void;onCreate:(input:{name:string;roleId:AgentRoleId;workstationId:WorkstationId})=>void;error:string};
const shortNames:Record<AgentRoleId,string>={"project-manager":"PM","security-engineer":"SEC","software-engineer":"DEV","ui-ux-designer":"UX",tester:"QA","ai-engineer":"AI"};
const label=(id:WorkstationId)=>id.replaceAll("-"," ").toUpperCase();

export default function AgentCreationForm({agents,role,onRoleChange,onCreate,error}:Props){
  const [name,setName]=useState("");
  const [station,setStation]=useState<"auto"|WorkstationId>("auto");
  const available=AGENT_WORKSTATIONS.filter((item)=>!agents.some((agent)=>agent.workstationId===item.id));
  const assignedStation=station==="auto"?firstAvailableWorkstation(agents):station;
  const submit=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(assignedStation) onCreate({name,roleId:role,workstationId:assignedStation});
  };

  return <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.05fr_.95fr]">
    <div>
      <div className="mb-3 text-xs font-semibold uppercase tracking-[.18em] text-cyan-200/70">Choose a role <span className="normal-case tracking-normal text-slate-500">· Select to preview</span></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {AGENT_ROLE_IDS.map((id)=>{
          const item=AGENT_ROLE_REGISTRY[id]; const selected=role===id;
          return <button key={id} type="button" onClick={()=>onRoleChange(id)} aria-pressed={selected} className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition ${selected?"border-cyan-300/70 bg-cyan-300/10":"border-white/10 bg-white/[.025] hover:border-cyan-300/30"}`}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border text-xs font-bold" style={{color:item.signatureColor,borderColor:`${item.signatureColor}66`,backgroundColor:`${item.signatureColor}15`}}>{shortNames[id]}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold text-slate-100">{item.displayName}</span><span className="block text-[10px] text-slate-400">{item.description}</span></span>
          </button>;
        })}
      </div>
      <label className="mt-5 block text-xs font-medium text-slate-300" htmlFor="agent-name">Agent name</label>
      <input id="agent-name" maxLength={40} required value={name} onChange={(event)=>setName(event.target.value)} placeholder={`Name your ${AGENT_ROLE_REGISTRY[role].displayName.toLowerCase()}`} className="mt-2 w-full rounded-lg border border-white/10 bg-[#07111e] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-300/60" />
      <label className="mt-4 block text-xs font-medium text-slate-300" htmlFor="agent-workstation">Workstation</label>
      <select id="agent-workstation" value={station} onChange={(event)=>setStation(event.target.value as "auto"|WorkstationId)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#07111e] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-300/60" disabled={available.length===0}>
        <option value="auto">Auto assign first available</option>
        {available.map((item)=><option key={item.id} value={item.id}>{label(item.id)}</option>)}
      </select>
      {error&&<p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      {available.length===0&&<p className="mt-3 text-xs text-amber-200">All six regular workstations are occupied.</p>}
      <button type="submit" disabled={available.length===0} className="mt-5 w-full rounded-lg border border-cyan-300/40 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-40">Register agent{assignedStation?` · ${label(assignedStation)}`:""}</button>
    </div>
    <div className="rounded-2xl border border-white/10 bg-[#081522] p-4">
      <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Character preview</span><span className="h-2 w-2 rounded-full" style={{backgroundColor:AGENT_ROLE_REGISTRY[role].signatureColor}}/></div>
      <AgentModelPreview role={role}/>
      <h3 className="mt-3 text-lg font-semibold text-white">{AGENT_ROLE_REGISTRY[role].displayName}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-400">{AGENT_ROLE_REGISTRY[role].description}</p>
      <p className="mt-3 text-[10px] uppercase tracking-[.14em] text-slate-500">Preview only · disconnected</p>
    </div>
  </form>;
}
