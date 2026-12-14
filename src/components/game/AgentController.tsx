"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import AgentCharacter from "./AgentCharacter";
import { AGENT_ROLE_REGISTRY, type AgentAnimation } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, getWorkstationAnchors } from "@/lib/game-config";
import { findAgentRoute, getApproachPoint, type Point2 } from "@/lib/agents/agent-navigation";
import type { AgentRecord, AgentLifecycleStatus } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, ProjectRecord } from "@/lib/agents/execution-types";
import { EXECUTIVE_STANDING_POINT } from "@/lib/game-config";
import type { AgentGesture } from "./AgentCharacter";

type Props={agent:AgentRecord;index:number;spawned:boolean;executionState:ExecutionState;project:ProjectRecord|null;workflowEvents:ExecutionEvent[];team:readonly AgentRecord[];hideNameplates:boolean;simulation?:boolean;animationOverride?:AgentAnimation|null;speedMultiplier?:number;onHandoffAck:(projectId:string,eventId:string,agentId:string,outcome:"arrived"|"navigation-failed")=>void;onStatus:(id:string,status:AgentLifecycleStatus)=>void;onDeparted:(id:string)=>void};
const SPEED=2.15;
const spawnFor=(index:number):[number,number,number]=>[-9.5+(index%3)*1.15,0,9.5+Math.floor(index/3)*1.3];
const toVector=(p:Point2)=>new THREE.Vector3(p.x,0,p.z);

function AgentController({agent,index,spawned,executionState,project,workflowEvents,team,hideNameplates,simulation=false,animationOverride=null,speedMultiplier=1,onHandoffAck,onStatus,onDeparted}:Props){
 const group=useRef<THREE.Group>(null),path=useRef<THREE.Vector3[]>([]),cursor=useRef(0),status=useRef<AgentLifecycleStatus>(spawned?"Arriving":"Available");
 const stage=useRef<"approach"|"chair-side"|"seat"|"seated"|"relocate-side"|"exit-side"|"exit"|"done">(spawned?"approach":"seated");
 const activeWorkstation=useRef(agent.workstationId),initialized=useRef(false),wait=useRef(0),entryDelay=useRef(index*0.65);
 const seenEvents=useRef(new Set<string>()),seenProject=useRef(""),velocity=useRef(0),workflow=useRef<{eventId:string;kind:string;phase:"standing"|"moving"|"talking"|"returning"|"waiting";timer:number;goal:[number,number,number]|null;partner:[number,number,number]|null}>({eventId:"",kind:"",phase:"waiting",timer:0,goal:null,partner:null});
 const [workflowGesture,setWorkflowGesture]=useState<AgentGesture>(null),[workflowAnimation,setWorkflowAnimation]=useState<AgentAnimation|null>(null);
 const forward=useRef(new THREE.Vector3(0,0,1)),rotation=useRef(new THREE.Quaternion()),modelForward=useRef(new THREE.Vector3(0,0,1)),sideRef=useRef(new THREE.Vector3()),seatRef=useRef(new THREE.Vector3());
 const workstation=AGENT_WORKSTATIONS.find((item)=>item.id===agent.workstationId)!;
 const anchors=useMemo(()=>getWorkstationAnchors(workstation),[workstation]);
 const seatedRotation=useMemo(()=>new THREE.Quaternion().setFromEuler(new THREE.Euler(...anchors.seatedOrientation)),[anchors]);
 const side=useMemo(()=>new THREE.Vector3(workstation.x+(workstation.x<0?4.8:-4.8),0,anchors.seatPosition[2]),[workstation,anchors.seatPosition]);
 const goal=useMemo(()=>getApproachPoint(agent.workstationId),[agent.workstationId]);
 const role=AGENT_ROLE_REGISTRY[agent.roleId];
 const moveTo=useCallback((from:THREE.Vector3,to:Point2,passDesk?:typeof agent.workstationId)=>{
   const route=findAgentRoute({x:from.x,z:from.z},to,passDesk);
   if(!route){status.current="Blocked";onStatus(agent.id,"Blocked");path.current=[];cursor.current=0;return false;}
   path.current=route.slice(1).map(toVector);cursor.current=0;return true;
 },[agent,onStatus]);
 const setLifecycle=useCallback((next:AgentLifecycleStatus)=>{if(status.current===next)return;status.current=next;onStatus(agent.id,next);},[agent.id,onStatus]);
 const routeWorkflow=useCallback((eventId:string,kind:string,point:[number,number,number],partner:[number,number,number]|null=null)=>{
   if(!group.current)return false;
   const route=findAgentRoute({x:group.current.position.x,z:group.current.position.z},{x:point[0],z:point[2]},activeWorkstation.current);
   if(!route){workflow.current={eventId,kind,phase:"waiting",timer:0,goal:null,partner};return false;}
   path.current=route.slice(1).map(toVector);cursor.current=0;velocity.current=0;workflow.current={eventId,kind,phase:"standing",timer:.35,goal:point,partner};setWorkflowAnimation("Idle");setWorkflowGesture(null);return true;
 },[]);
 useEffect(()=>{
   if(!project)return;
   if(seenProject.current!==project.id){seenEvents.current.clear();seenProject.current=project.id;}
   for(const event of workflowEvents){
     if(typeof event.id!=="string"||seenEvents.current.has(event.id))continue;
     seenEvents.current.add(event.id);
     const self=agent.id;
     if(event.type==="ProjectObjectiveReceived"&&event.agentId===self){routeWorkflow(event.id,"planning-return",anchors.seatPosition);continue;}
     if((event.type==="HandoffStarted"||event.type==="IncidentHandoffStarted")&&(event.fromAgentId===self||event.toAgentId===self)){
       const from=team.find((item)=>item.id===event.fromAgentId),to=team.find((item)=>item.id===event.toAgentId);
       const a=from&&AGENT_WORKSTATIONS.find((item)=>item.id===from.workstationId),b=to&&AGENT_WORKSTATIONS.find((item)=>item.id===to.workstationId);
       const midpoint:[number,number,number]=a&&b?[(Math.sign(a.x)===Math.sign(b.x)?Math.sign(a.x)*5:0),0,(a.z+b.z)/2+4.8]:anchors.approachPoint;
       const point:[number,number,number]=[midpoint[0]+(event.fromAgentId===self?-.7:.7),0,midpoint[2]];
       const partner:[number,number,number]=[midpoint[0]+(event.fromAgentId===self?.7:-.7),0,midpoint[2]];
       const kind=event.type==="IncidentHandoffStarted"?(event.fromAgentId===self?"incident-talk":"incident-listen"):(event.fromAgentId===self?"handoff-talk":"handoff-listen");
       if(!routeWorkflow(event.id,kind,point,partner)){if(!simulation)onHandoffAck(project.id,event.id,self,"navigation-failed");setLifecycle("Blocked");}
       else setLifecycle(kind.startsWith("incident-")?"Blocked":"Navigating");
       continue;
     }
     if((event.type==="HandoffCompleted"||event.type==="IncidentHandoffCompleted")&&(event.fromAgentId===self||event.toAgentId===self))continue;
     if((event.type==="HandoffFallback"||event.type==="IncidentHandoffFallback")&&(event.fromAgentId===self||event.toAgentId===self)){routeWorkflow(event.id,event.type==="IncidentHandoffFallback"?"incident-return":"return",anchors.seatPosition);continue;}
     if(event.type==="SimulationWalkToWorkstation"&&event.agentId===self){routeWorkflow(event.id,"workstation-visit",anchors.approachPoint);setLifecycle("Navigating");continue;}
     if(event.type==="SimulationReturnToWorkstation"&&event.agentId===self){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(event.type==="TaskStarted"&&event.agentId===self){routeWorkflow(event.id,"work-start",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(event.type==="TaskCompleted"&&event.agentId===self){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if((event.type==="TaskBlocked"||event.type==="TaskFailed"||event.type==="IncidentReported")&&event.agentId===self){setLifecycle("Blocked");if(agent.roleId==="project-manager")routeWorkflow(event.id,"owner-decision",EXECUTIVE_STANDING_POINT);continue;}
     if((event.type==="OwnerDecisionRequired"||event.type==="ProjectReportReady")&&event.agentId===self){if(routeWorkflow(event.id,event.type==="ProjectReportReady"?"report":"owner-decision",EXECUTIVE_STANDING_POINT))setLifecycle("Navigating");else setLifecycle("Blocked");continue;}
     if(event.type==="OwnerInteraction"&&event.agentId===self){continue;}
     if(event.type==="OwnerDecisionReceived"&&(event.agentId===self||event.managerAgentId===self)){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(event.type==="ProjectCancelled"&&(event.agentId===self||(Array.isArray(event.agentIds)&&event.agentIds.includes(self)))){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");}
   }
 },[agent,anchors,project,workflowEvents,team,routeWorkflow,onHandoffAck,setLifecycle,simulation]);

 useEffect(()=>{
   const object=group.current;if(!object)return;
   sideRef.current.copy(side);seatRef.current.fromArray(anchors.seatPosition);
   if(!initialized.current){initialized.current=true;activeWorkstation.current=agent.workstationId;
     if(spawned){object.position.set(...spawnFor(index));stage.current="approach";setLifecycle("Arriving");moveTo(object.position,goal);}
     else{object.position.fromArray(anchors.seatPosition);object.rotation.set(...anchors.seatedOrientation);stage.current="seated";setLifecycle("Available");}
     return;
   }
   if(activeWorkstation.current!==agent.workstationId){
     const previousId=activeWorkstation.current,previous=AGENT_WORKSTATIONS.find((item)=>item.id===previousId)!;
     activeWorkstation.current=agent.workstationId;stage.current="relocate-side";setLifecycle("Relocating");
     moveTo(object.position,{x:previous.x+(previous.x<0?4.8:-4.8),z:previous.z+2.65*previous.scale},previousId);
   }
 },[agent.workstationId,anchors,goal,index,moveTo,side,spawned,setLifecycle]);

 useEffect(()=>{
   if(agent.lifecycleStatus!=="Leaving"||status.current==="Leaving")return;
   setLifecycle("Leaving");stage.current="exit-side";
   if(group.current)moveTo(group.current.position,{x:sideRef.current.x,z:sideRef.current.z},agent.workstationId);
 },[agent.lifecycleStatus,agent.workstationId,moveTo,setLifecycle]);

 useFrame((_,delta)=>{
   const object=group.current;if(!object)return;
   const dt=Math.min(delta,0.05),points=path.current,position=object.position;
   const motion=workflow.current;
   if(motion.phase==="standing"){motion.timer-=dt;if(motion.timer<=0){motion.phase="moving";setWorkflowAnimation("Walk");}return;}
   if(motion.phase==="moving"||motion.phase==="returning"){
     if(cursor.current<points.length){const target=points[cursor.current],dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);if(distance<.16){cursor.current++;}else{const desired=Math.min(SPEED,Math.max(.3,distance*2.2));velocity.current+=(desired-velocity.current)*(1-Math.exp(-5*dt));const step=Math.min(distance,velocity.current*dt*speedMultiplier),dirX=dx/distance,dirZ=dz/distance;position.x+=dirX*step;position.z+=dirZ*step;forward.current.set(dirX,0,dirZ);rotation.current.setFromUnitVectors(modelForward.current,forward.current);object.quaternion.slerp(rotation.current,1-Math.exp(-8*dt));}return;}
     if(motion.phase==="returning"){position.lerp(seatRef.current,1-Math.exp(-8*dt));object.quaternion.slerp(seatedRotation,1-Math.exp(-8*dt));if(position.distanceToSquared(seatRef.current)>.0064)return;position.copy(seatRef.current);object.quaternion.copy(seatedRotation);if(project&&!simulation&&!motion.eventId.startsWith("sim-"))onHandoffAck(project.id,motion.eventId,agent.id,"arrived");motion.phase="waiting";setLifecycle(motion.kind.startsWith("incident-")?"Blocked":"Available");setWorkflowAnimation(motion.kind.startsWith("incident-")?"Idle":null);setWorkflowGesture(null);return;}
     if(motion.kind.endsWith("-talk")||motion.kind.endsWith("-listen")){if(motion.partner){forward.current.set(motion.partner[0]-position.x,0,motion.partner[2]-position.z).normalize();rotation.current.setFromUnitVectors(modelForward.current,forward.current);object.quaternion.slerp(rotation.current,1-Math.exp(-6*dt));}motion.phase="talking";motion.timer=2.4;setWorkflowAnimation("Idle");setWorkflowGesture(motion.kind.endsWith("-listen")?"Listen":motion.kind.startsWith("incident-")?"Present":"Talk");return;}
     if(motion.kind==="workstation-visit"){motion.phase="waiting";setLifecycle("Available");setWorkflowAnimation("Idle");return;}
     motion.phase="waiting";if(motion.kind==="report"||motion.kind==="owner-decision"){setLifecycle("Available");setWorkflowAnimation("Idle");setWorkflowGesture("Present");}else if(motion.kind==="incident-report"||motion.kind==="incident-return"){setLifecycle("Blocked");setWorkflowAnimation("Idle");setWorkflowGesture(null);}else{position.fromArray(anchors.seatPosition);object.quaternion.copy(seatedRotation);setLifecycle("Available");setWorkflowAnimation(null);setWorkflowGesture(null);}return;
   }
   if(motion.phase==="talking"){motion.timer-=dt;if(motion.timer<=0){const route=findAgentRoute({x:position.x,z:position.z},{x:anchors.seatPosition[0],z:anchors.seatPosition[2]},activeWorkstation.current);if(route){path.current=route.slice(1).map(toVector);cursor.current=0;velocity.current=0;motion.phase="returning";setWorkflowAnimation("Walk");setWorkflowGesture(null);}else{if(project&&!simulation&&!motion.eventId.startsWith("sim-"))onHandoffAck(project.id,motion.eventId,agent.id,"navigation-failed");motion.phase="waiting";}}return;}
   if(motion.phase==="waiting"&&(motion.kind==="report"||motion.kind==="owner-decision")&&motion.goal){position.set(...motion.goal);}
   if(stage.current==="approach"&&spawned&&entryDelay.current>0){entryDelay.current=Math.max(0,entryDelay.current-dt);return;}
   if(cursor.current<points.length){
     const target=points[cursor.current],dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);
     if(distance<0.15){cursor.current++;return;}
     const desired=Math.min(SPEED,Math.max(.3,distance*2.2));velocity.current+=(desired-velocity.current)*(1-Math.exp(-5*dt));const step=Math.min(distance,velocity.current*dt*speedMultiplier),dirX=dx/distance,dirZ=dz/distance;
     position.x+=dirX*step;position.z+=dirZ*step;forward.current.set(dirX,0,dirZ);
     rotation.current.setFromUnitVectors(modelForward.current,forward.current);object.quaternion.slerp(rotation.current,1-Math.exp(-8*dt));
     return;
   }
   if(stage.current==="approach"){
     if(!moveTo(position,{x:sideRef.current.x,z:sideRef.current.z},agent.workstationId)){wait.current+=dt;if(wait.current>2){wait.current=0;if(moveTo(position,{x:sideRef.current.x,z:sideRef.current.z},agent.workstationId))setLifecycle("Navigating");}return;}
     stage.current="chair-side";setLifecycle("Navigating");return;
   }
   if(stage.current==="relocate-side"){
     if(moveTo(position,goal)){stage.current="approach";setLifecycle("Navigating");}
     else{wait.current+=dt;if(wait.current>2){wait.current=0;moveTo(position,goal,activeWorkstation.current);}}
     return;
   }
   if(stage.current==="chair-side"||stage.current==="seat"){
     stage.current="seat";position.lerp(seatRef.current,1-Math.exp(-4*dt));object.quaternion.slerp(seatedRotation,1-Math.exp(-5*dt));
     if(position.distanceToSquared(seatRef.current)<0.012){position.copy(seatRef.current);object.quaternion.copy(seatedRotation);stage.current="seated";setLifecycle("Available");}
     return;
   }
   if(stage.current==="exit-side"){
     stage.current="exit";
     if(!moveTo(position,{x:-9,z:10})){onDeparted(agent.id);return;}
     return;
   }
   if(stage.current==="exit"&&cursor.current>=points.length){stage.current="done";onDeparted(agent.id);}
 });
 const latestAgentEvent=[...workflowEvents].reverse().find((event)=>event.agentId===agent.id);
 const latestSelfEvent=[...workflowEvents].reverse().find((event)=>event.agentId===agent.id);
 const gesture:AgentGesture=latestAgentEvent?.type==="OwnerInteraction"?"Acknowledge":workflowGesture;
 const eventAnimation:AgentAnimation|null=latestSelfEvent?.type==="TaskStarted"?"Work":latestSelfEvent&&["TaskBlocked","TaskFailed","IncidentReported"].includes(latestSelfEvent.type)?"Idle":null;
 const animation:AgentAnimation=animationOverride??(executionState==="Running"?"Work":eventAnimation??workflowAnimation??(agent.lifecycleStatus==="Available"?"Sit":agent.lifecycleStatus==="Blocked"?"Idle":"Walk"));
 const speechEvent=[...workflowEvents].reverse().find((event)=>typeof event.speech==="string"&&(event.agentId===agent.id||event.fromAgentId===agent.id||event.toAgentId===agent.id));
 const speech=speechEvent&&(speechEvent.agentId===agent.id||speechEvent.fromAgentId===undefined||speechEvent.fromAgentId===agent.id)?speechEvent.speech:undefined;
 return <group ref={group}><AgentCharacter role={agent.roleId} animation={animation} gesture={gesture}/>{!hideNameplates&&<Html position={[0,2.25,0]} center distanceFactor={17} occlude={false} zIndexRange={[1,0]} style={{pointerEvents:"none"}}><div className="flex flex-col items-center gap-1">{typeof speech==="string"&&<div key={String(speechEvent?.id??"")} style={{transform:"scale(2.5)",transformOrigin:"bottom center"}} className="speech-bubble w-56 max-w-56 whitespace-normal break-words rounded-lg border border-cyan-200/25 bg-[#071321]/95 px-3 py-2 text-[14px] leading-5 text-cyan-50 shadow-lg">{speech}</div>}<div className="max-w-36 rounded-md border border-white/15 bg-[#071321]/90 px-2 py-1 text-center shadow-lg"><div style={{color:role.signatureColor}} className="whitespace-nowrap text-[14px] font-semibold">{agent.name}</div><div className="text-[12px] leading-4 text-slate-200">{role.displayName}</div><div className="text-[12px] leading-4 text-slate-300">{gesture??agent.lifecycleStatus}{executionState!=="Disconnected"?` · ${executionState}`:""}</div></div></div></Html>}</group>;
}

export default memo(AgentController);
