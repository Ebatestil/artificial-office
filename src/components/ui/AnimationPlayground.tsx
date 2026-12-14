"use client";

import { useEffect, useRef, useState } from "react";
import { AGENT_ANIMATIONS, AGENT_ROLE_IDS, AGENT_ROLE_REGISTRY, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent } from "@/lib/agents/execution-types";

type ScenarioAction = { after: number; type: string; actor?: AgentRoleId; target?: AgentRoleId; speech?: string };
type Scenario = { id: string; label: string; actions: ScenarioAction[] };
const roleName = (id: AgentRoleId) => AGENT_ROLE_REGISTRY[id].displayName;
const scenarios: Scenario[] = [
  { id:"owner", label:"1 · Project Manager approaches owner", actions:[{after:0,type:"ProjectReportReady",actor:"project-manager",speech:"I have an update for you."}] },
  { id:"assign", label:"2 · Project Manager assigns a task", actions:[{after:0,type:"HandoffStarted",actor:"project-manager",target:"software-engineer",speech:"Tony, please review the application."}] },
  { id:"talk", label:"3 · Two agents communicate", actions:[{after:0,type:"HandoffStarted",actor:"ui-ux-designer",target:"tester",speech:"Could you check this screen flow?"}] },
  { id:"walk", label:"4 · Agent walks to a workstation", actions:[{after:0,type:"SimulationWalkToWorkstation",actor:"software-engineer",speech:"I am heading to my desk."}] },
  { id:"work", label:"5 · Agent sits and starts working", actions:[{after:0,type:"TaskStarted",actor:"software-engineer",speech:"I am starting the review."}] },
  { id:"finish", label:"6 · Agent completes an assignment", actions:[{after:0,type:"TaskCompleted",actor:"software-engineer",speech:"The review is complete."}] },
  { id:"report", label:"7 · Agent reports completion", actions:[{after:0,type:"HandoffStarted",actor:"software-engineer",target:"project-manager",speech:"Rudeus, I have finished the review."}] },
  { id:"blocked", label:"8 · Agent encounters a blocker", actions:[{after:0,type:"TaskBlocked",actor:"security-engineer",speech:"I found a configuration blocker."}] },
  { id:"blocker-report", label:"9 · Agent reports blocker to Project Manager", actions:[{after:0,type:"IncidentHandoffStarted",actor:"security-engineer",target:"project-manager",speech:"Rudeus, I need help with this configuration."}] },
  { id:"owner-blocker", label:"10 · Project Manager approaches owner", actions:[{after:0,type:"ProjectReportReady",actor:"project-manager",speech:"I need your input to continue safely."}] },
  { id:"meeting", label:"11 · Team meeting", actions:[{after:0,type:"HandoffStarted",actor:"project-manager",target:"tester",speech:"Let's meet to review the release."},{after:1200,type:"HandoffStarted",actor:"ai-engineer",target:"project-manager",speech:"I will join with the model findings."}] },
  { id:"collab", label:"12 · Multiple specialist collaboration", actions:[{after:0,type:"HandoffStarted",actor:"software-engineer",target:"security-engineer",speech:"Please review the authentication changes."},{after:900,type:"HandoffStarted",actor:"tester",target:"software-engineer",speech:"I will verify the updated flow."}] },
  { id:"return", label:"13 · All agents return to workstations", actions:AGENT_ROLE_IDS.map((actor,index)=>({after:index*450,type:"SimulationReturnToWorkstation",actor})) },
  { id:"lifecycle", label:"14 · Complete simulated project lifecycle", actions:[{after:0,type:"HandoffStarted",actor:"project-manager",target:"ui-ux-designer",speech:"Please review the login experience."},{after:2200,type:"TaskStarted",actor:"ui-ux-designer",speech:"I am reviewing the screen layout."},{after:4300,type:"TaskCompleted",actor:"ui-ux-designer",speech:"The design review is ready."},{after:6200,type:"IncidentHandoffStarted",actor:"ui-ux-designer",target:"project-manager",speech:"One issue needs your attention."},{after:9000,type:"ProjectReportReady",actor:"project-manager",speech:"The team update is ready."},{after:12000,type:"SimulationReturnToWorkstation",actor:"project-manager"},{after:12000,type:"SimulationReturnToWorkstation",actor:"ui-ux-designer"}] },
];

type Props = { agents: readonly AgentRecord[]; active: boolean; disabled?: boolean; onActiveChange: (active: boolean) => void; onEventsChange: (events: ExecutionEvent[] | ((current:ExecutionEvent[])=>ExecutionEvent[])) => void; onPreview: (role: AgentRoleId | null, animation: AgentAnimation | null, speed: number) => void };

export default function AnimationPlayground({ agents, active, disabled=false, onActiveChange, onEventsChange, onPreview }: Props) {
  const [scenarioId,setScenarioId]=useState(scenarios[0].id),[selectedRole,setSelectedRole]=useState<AgentRoleId>("project-manager"),[targetRole,setTargetRole]=useState<AgentRoleId>("software-engineer"),[animation,setAnimation]=useState<AgentAnimation>("Idle"),[speed,setSpeed]=useState(1),[playing,setPlaying]=useState(false),[paused,setPaused]=useState(false),[status,setStatus]=useState("Ready to simulate");
  const timer=useRef<number[]>([]), started=useRef(0), elapsed=useRef(0), actions=useRef<ScenarioAction[]>([]), completed=useRef(new Set<number>()), eventSequence=useRef(0);
  const clear=()=>{timer.current.forEach(window.clearTimeout);timer.current=[];};
  const reset=()=>{clear();setPlaying(false);setPaused(false);elapsed.current=0;completed.current.clear();eventSequence.current=0;onEventsChange(agents.map((agent,index)=>({id:`sim-reset-${Date.now()}-${index}`,type:"SimulationReturnToWorkstation",agentId:agent.id,timestamp:new Date().toISOString()})));setStatus("Agents returning to their workstations");onPreview(null,null,speed);};
  const activeScenario=scenarios.find(item=>item.id===scenarioId)!;
  const runFrom=(offset:number)=>{
    clear();started.current=performance.now();setPlaying(true);setPaused(false);setStatus("Simulation running · no runner calls");
    const pending=actions.current.map((action,index)=>({action,index})).filter(({index})=>!completed.current.has(index));
    pending.forEach(({action,index})=>{const delay=Math.max(0,(action.after-offset)/speed);timer.current.push(window.setTimeout(()=>{
      completed.current.add(index);
      const actor=agents.find(agent=>agent.roleId===(action.actor??selectedRole));
      const target=agents.find(agent=>agent.roleId===(action.target??targetRole));
      if(action.type==="HandoffStarted"||action.type==="IncidentHandoffStarted"){
        if(!actor||!target)return;
        const id=`sim-${scenarioId}-${eventSequence.current++}-${crypto.randomUUID()}`;
        const event:ExecutionEvent={id,type:action.type,fromAgentId:actor.id,toAgentId:target.id,timestamp:new Date().toISOString(),speech:action.speech};
        onEventsChange(current=>[...current,event]);
      }else{
        if(!actor)return;
        const id=`sim-${scenarioId}-${eventSequence.current++}-${crypto.randomUUID()}`;
        const event:ExecutionEvent={id,type:action.type,agentId:actor.id,timestamp:new Date().toISOString(),speech:action.speech};
        onEventsChange(current=>[...current,event]);
      }
    },delay));});
    const duration=Math.max(...actions.current.map(action=>action.after),0);
    timer.current.push(window.setTimeout(()=>{setPlaying(false);setPaused(false);setStatus("Simulation finished · ready to replay");},Math.max(100,duration/speed+6500)));
  };
  const play=()=>{
    actions.current=activeScenario.actions.map((item)=>{
      if(activeScenario.id==="assign")return {...item,target:targetRole};
      if(["talk"].includes(activeScenario.id))return {...item,actor:selectedRole,target:targetRole};
      if(["walk","work","finish","report","blocked","blocker-report"].includes(activeScenario.id))return {...item,actor:selectedRole};
      return item;
    });
    completed.current.clear();eventSequence.current=0;elapsed.current=0;onEventsChange([]);onPreview(null,null,speed);runFrom(0);
  };
  const pause=()=>{if(!playing||paused)return;elapsed.current+=(performance.now()-started.current)*speed;clear();setPaused(true);setPlaying(false);setStatus("Simulation paused");};
  const resume=()=>{if(!paused)return;runFrom(elapsed.current);};
  useEffect(()=>()=>clear(),[]);
  useEffect(()=>{if(active)onPreview(null,null,speed);},[active,speed,onPreview]);
  if(!active)return <button type="button" className="performance-toggle" disabled={disabled} title={disabled?"Finish or cancel the active project first":undefined} onClick={()=>onActiveChange(true)}>Open animation playground</button>;
  return <section className="playground-panel" aria-label="Animation Playground"><header><div><strong>Animation Playground</strong><span>Simulation only · no Codex runner or project writes</span></div><button type="button" aria-label="Close animation playground" onClick={()=>{reset();onActiveChange(false);}}>×</button></header>
    <label>Scenario<select value={scenarioId} disabled={playing} onChange={event=>setScenarioId(event.target.value)}>{scenarios.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <div className="playground-grid"><label>Agent<select value={selectedRole} onChange={event=>setSelectedRole(event.target.value as AgentRoleId)}>{AGENT_ROLE_IDS.map(id=><option key={id} value={id}>{roleName(id)}</option>)}</select></label><label>Target<select value={targetRole} onChange={event=>setTargetRole(event.target.value as AgentRoleId)}>{AGENT_ROLE_IDS.map(id=><option key={id} value={id}>{roleName(id)}</option>)}</select></label></div>
    <div className="playground-grid"><label>Preview animation<select value={animation} onChange={event=>{const next=event.target.value as AgentAnimation;setAnimation(next);onPreview(selectedRole,next,speed);}}>{AGENT_ANIMATIONS.map(item=><option key={item}>{item}</option>)}</select></label><label>Playback speed<select value={speed} disabled={playing} onChange={event=>setSpeed(Number(event.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option><option value={2}>2×</option></select></label></div>
    <div className="playground-actions"><button onClick={play}>Play</button><button onClick={play}>Restart</button><button onClick={pause} disabled={!playing}>Pause</button><button onClick={resume} disabled={!paused}>Resume</button><button onClick={()=>{reset();setStatus("Simulation stopped · agents returning to workstations");}}>Stop</button><button onClick={reset}>Reset positions</button></div><p aria-live="polite">{status}</p>
  </section>;
}
