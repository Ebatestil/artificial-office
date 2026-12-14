"use client";

import { AGENT_ROLE_REGISTRY, type AgentRoleId } from "@/lib/agent-roles";

const shortNames:Record<AgentRoleId,string>={"project-manager":"PM","security-engineer":"SEC","software-engineer":"DEV","ui-ux-designer":"UX",tester:"QA","ai-engineer":"AI"};
export default function AgentModelPreview({role}:{role:AgentRoleId}){
 const item=AGENT_ROLE_REGISTRY[role];
 return <div className="relative grid h-44 w-full place-items-center overflow-hidden rounded-xl border border-cyan-400/25 bg-[radial-gradient(ellipse_at_50%_100%,#12384b_0%,#0a1c2d_48%,#07111f_100%)]">
   <div className="absolute inset-x-8 bottom-0 h-20 rounded-full bg-cyan-300/10 blur-2xl"/>
   <div className="relative grid h-24 w-24 place-items-center rounded-full border text-2xl font-bold shadow-[0_0_48px_#22d3ee20]" style={{color:item.signatureColor,borderColor:`${item.signatureColor}66`,backgroundColor:`${item.signatureColor}12`}}>
     <div className="absolute -top-8 h-12 w-12 rounded-full border border-white/20 bg-slate-300/10"/>
     {shortNames[role]}
   </div>
   <span className="absolute bottom-3 text-[9px] uppercase tracking-[.2em] text-cyan-100/60">{item.displayName} · character loaded in world</span>
 </div>;
}
