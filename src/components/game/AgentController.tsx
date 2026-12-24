"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import AgentCharacter from "./AgentCharacter";
import type { AgentAnimation } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, getWorkstationAnchors } from "@/lib/game-config";
import { findAgentRoute, getApproachPoint, type Point2 } from "@/lib/agents/agent-navigation";
import type { AgentRecord, AgentLifecycleStatus } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, ProjectRecord } from "@/lib/agents/execution-types";
import { EXECUTIVE_STANDING_POINT } from "@/lib/game-config";
import type { AgentGesture } from "./AgentCharacter";
import type { AgentNameplateRegistry } from "./AgentNameplate";

type Props={agent:AgentRecord;index:number;spawned:boolean;executionState:ExecutionState;project:ProjectRecord|null;workflowEvents:ExecutionEvent[];team:readonly AgentRecord[];nameplates:AgentNameplateRegistry;ownerChatRequest?:number|null;onOwnerChatArrival?:(agentId:string,request:number,arrived:boolean)=>void;simulation?:boolean;animationOverride?:AgentAnimation|null;speedMultiplier?:number;onHandoffAck:(projectId:string,eventId:string,agentId:string,outcome:"arrived"|"navigation-failed")=>void;onStatus:(id:string,status:AgentLifecycleStatus)=>void;onDeparted:(id:string)=>void};
const SPEED=5.5;
const NAMEPLATE_OFFSETS:readonly [number,number][]=[[0,0],[0,-72],[0,72],[120,0],[-120,0],[120,-72],[-120,-72],[120,72],[-120,72],[0,-144],[0,144],[180,0],[-180,0]];
const spawnFor=(index:number):[number,number,number]=>[-9.5+(index%3)*1.15,0,9.5+Math.floor(index/3)*1.3];
const toVector=(p:Point2)=>new THREE.Vector3(p.x,0,p.z);

function AgentController({agent,index,spawned,executionState,project,workflowEvents,team,nameplates,ownerChatRequest=null,onOwnerChatArrival,simulation=false,animationOverride=null,speedMultiplier=1,onHandoffAck,onStatus,onDeparted}:Props){
 const group=useRef<THREE.Group>(null),path=useRef<THREE.Vector3[]>([]),cursor=useRef(0),status=useRef<AgentLifecycleStatus>(spawned?"Arriving":"Available");
 const stage=useRef<"approach"|"chair-side"|"seat"|"seated"|"relocate-side"|"exit-side"|"exit"|"done">(spawned?"approach":"seated");
 const activeWorkstation=useRef(agent.workstationId),initialized=useRef(false),wait=useRef(0),entryDelay=useRef(index*0.65);
 const seenEvents=useRef(new Set<string>()),seenProject=useRef(""),velocity=useRef(0),workflow=useRef<{eventId:string;kind:string;phase:"standing"|"moving"|"talking"|"returning"|"waiting";timer:number;goal:[number,number,number]|null;partner:[number,number,number]|null}>({eventId:"",kind:"",phase:"waiting",timer:0,goal:null,partner:null});
 const [workflowGesture,setWorkflowGesture]=useState<AgentGesture>(null),[workflowAnimation,setWorkflowAnimation]=useState<AgentAnimation|null>(null);
 const forward=useRef(new THREE.Vector3(0,0,1)),rotation=useRef(new THREE.Quaternion()),modelForward=useRef(new THREE.Vector3(0,0,1)),sideRef=useRef(new THREE.Vector3()),seatRef=useRef(new THREE.Vector3());
 const projected=useRef(new THREE.Vector3()),overlayAnchor=useRef(new THREE.Vector3());
 const workstation=AGENT_WORKSTATIONS.find((item)=>item.id===agent.workstationId)!;
 const anchors=useMemo(()=>getWorkstationAnchors(workstation),[workstation]);
 const seatedRotation=useMemo(()=>new THREE.Quaternion().setFromEuler(new THREE.Euler(...anchors.seatedOrientation)),[anchors]);
 const side=useMemo(()=>new THREE.Vector3(workstation.x+(workstation.x<0?4.8:-4.8),0,anchors.seatPosition[2]),[workstation,anchors.seatPosition]);
 const goal=useMemo(()=>getApproachPoint(agent.workstationId),[agent.workstationId]);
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
 const lastOwnerChatRequest=useRef<number|null>(null);
 useEffect(()=>{
   if(agent.roleId!=="project-manager"||lastOwnerChatRequest.current===ownerChatRequest)return;
   lastOwnerChatRequest.current=ownerChatRequest;
   if(ownerChatRequest===null){if(workflow.current.kind==="owner-chat"){routeWorkflow("owner-chat-return","return",anchors.seatPosition);setLifecycle("Navigating");}return;}
   if(group.current&&Math.hypot(group.current.position.x-EXECUTIVE_STANDING_POINT[0],group.current.position.z-EXECUTIVE_STANDING_POINT[2])<.8){onOwnerChatArrival?.(agent.id,ownerChatRequest,true);return;}
   if(routeWorkflow(`owner-chat-${ownerChatRequest}`,"owner-chat",EXECUTIVE_STANDING_POINT))setLifecycle("Navigating");
   else onOwnerChatArrival?.(agent.id,ownerChatRequest,false);
 },[agent.id,agent.roleId,anchors.seatPosition,ownerChatRequest,onOwnerChatArrival,routeWorkflow,setLifecycle]);
 useEffect(()=>{
   if(!project && !workflowEvents.length)return;
   if(project && seenProject.current!==project.id){seenEvents.current.clear();seenProject.current=project.id;}
   for(const event of workflowEvents){
     if(typeof event.id!=="string"||seenEvents.current.has(event.id))continue;
     seenEvents.current.add(event.id);
     const self=agent.id;
     if(event.type==="MeetingStarted"&&event.agentId===self){
       const index=Number(event.seatIndex??0), x=index<3?-3.8:3.8,z=-6-(index%3)*2;
       if(routeWorkflow(event.id,"conference",[x,0,z],[0,0,z]))setLifecycle("Navigating");continue;
     }
     if(event.type==="MeetingEnded"&&event.agentId===self){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(workflow.current.kind==="conference"&&["TaskStarted","TaskCompleted","TaskFailed"].includes(event.type))continue;
     if(event.type==="ProjectObjectiveReceived"&&event.agentId===self){routeWorkflow(event.id,"planning-return",anchors.seatPosition);continue;}
     if((event.type==="HandoffStarted"||event.type==="IncidentHandoffStarted")&&(event.fromAgentId===self||event.toAgentId===self)){
       const from=team.find((item)=>item.id===event.fromAgentId),to=team.find((item)=>item.id===event.toAgentId);
       const a=from&&AGENT_WORKSTATIONS.find((item)=>item.id===from.workstationId),b=to&&AGENT_WORKSTATIONS.find((item)=>item.id===to.workstationId);
       const midpoint:[number,number,number]=a&&b?[(Math.sign(a.x)===Math.sign(b.x)?Math.sign(a.x)*5:0),0,(a.z+b.z)/2+4.8]:anchors.approachPoint;
       const point:[number,number,number]=[midpoint[0]+(event.fromAgentId===self?-.7:.7),0,midpoint[2]];
       const partner:[number,number,number]=[midpoint[0]+(event.fromAgentId===self?.7:-.7),0,midpoint[2]];
       const kind=event.type==="IncidentHandoffStarted"?(event.fromAgentId===self?"incident-talk":"incident-listen"):(event.fromAgentId===self?"handoff-talk":"handoff-listen");
       if(!routeWorkflow(event.id,kind,point,partner)){if(!simulation)onHandoffAck(project!.id,event.id,self,"navigation-failed");setLifecycle("Blocked");}
       else setLifecycle(kind.startsWith("incident-")?"Blocked":"Navigating");
       continue;
     }
     if((event.type==="HandoffCompleted"||event.type==="IncidentHandoffCompleted")&&(event.fromAgentId===self||event.toAgentId===self))continue;
     if((event.type==="HandoffFallback"||event.type==="IncidentHandoffFallback")&&(event.fromAgentId===self||event.toAgentId===self)){routeWorkflow(event.id,event.type==="IncidentHandoffFallback"?"incident-return":"return",anchors.seatPosition);continue;}
     if(event.type==="SimulationWalkToWorkstation"&&event.agentId===self){routeWorkflow(event.id,"workstation-visit",anchors.approachPoint);setLifecycle("Navigating");continue;}
     if(event.type==="SimulationReturnToWorkstation"&&event.agentId===self){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(event.type==="TaskStarted" && agent.roleId==="project-manager" && event.agentId!==self && ownerChatRequest!==null){
       const meeting:[number,number,number]=[EXECUTIVE_STANDING_POINT[0]+1.2,0,EXECUTIVE_STANDING_POINT[2]+1.2];
       if(routeWorkflow(`${event.id}-pm`,"handoff-listen",meeting,[EXECUTIVE_STANDING_POINT[0]-1.2,0,EXECUTIVE_STANDING_POINT[2]+1.2]))setLifecycle("Navigating");
       continue;
     }
     if((event.type==="TaskCompleted"||event.type==="TaskFailed") && agent.roleId==="project-manager" && event.agentId!==self && ownerChatRequest!==null){
       if(routeWorkflow(`${event.id}-pm-return`,"pm-return",EXECUTIVE_STANDING_POINT))setLifecycle("Navigating");
       continue;
     }
     if(event.type==="TaskStarted"&&event.agentId===self){
       const meeting:[number,number,number]=[EXECUTIVE_STANDING_POINT[0]-1.2,0,EXECUTIVE_STANDING_POINT[2]+1.2];
       if(routeWorkflow(event.id,"worker-talk",meeting,EXECUTIVE_STANDING_POINT))setLifecycle("Navigating");
       else {routeWorkflow(event.id,"work-start",anchors.seatPosition);setLifecycle("Navigating");} continue;
     }
     if(event.type==="TaskCompleted"&&event.agentId===self){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if((event.type==="TaskBlocked"||event.type==="TaskFailed"||event.type==="IncidentReported")&&event.agentId===self){setLifecycle("Blocked");if(agent.roleId==="project-manager")routeWorkflow(event.id,"owner-decision",EXECUTIVE_STANDING_POINT);continue;}
     if((event.type==="OwnerDecisionRequired"||event.type==="ProjectReportReady")&&event.agentId===self){if(routeWorkflow(event.id,event.type==="ProjectReportReady"?"report":"owner-decision",EXECUTIVE_STANDING_POINT))setLifecycle("Navigating");else setLifecycle("Blocked");continue;}
     if(event.type==="OwnerInteraction"&&event.agentId===self){continue;}
     if(event.type==="OwnerDecisionReceived"&&(event.agentId===self||event.managerAgentId===self)){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");continue;}
     if(event.type==="ProjectCancelled"&&(event.agentId===self||(Array.isArray(event.agentIds)&&event.agentIds.includes(self)))){routeWorkflow(event.id,"return",anchors.seatPosition);setLifecycle("Navigating");}
   }
 },[agent,anchors,project,workflowEvents,team,routeWorkflow,onHandoffAck,setLifecycle,simulation,ownerChatRequest]);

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

 useFrame(({camera,size},delta)=>{
   const object=group.current;if(!object)return;
   const overlay=nameplates.get(agent.id);
   if(overlay?.root){
     object.getWorldPosition(overlayAnchor.current);
     overlayAnchor.current.y+=2.25;
     projected.current.copy(overlayAnchor.current).project(camera);
     const inView=projected.current.z>=-1&&projected.current.z<=1&&Math.abs(projected.current.x)<=1.1&&Math.abs(projected.current.y)<=1.1;
     overlay.x=(projected.current.x*.5+.5)*size.width;
     overlay.y=(-projected.current.y*.5+.5)*size.height;
     overlay.visible=inView;
     overlay.root.style.visibility=inView?"visible":"hidden";
     if(index===team.length-1){
       for(let memberIndex=0;memberIndex<team.length;memberIndex++){
         const member=team[memberIndex],entry=nameplates.get(member.id);
         if(!entry?.root||!entry.visible)continue;
         const width=entry.width||entry.root.offsetWidth,height=entry.height||entry.root.offsetHeight;
         let placed=false;
         for(const [offsetX,offsetY] of NAMEPLATE_OFFSETS){
           const candidateLeft=entry.x+offsetX-width/2,candidateTop=entry.y+offsetY-height;
           let overlaps=false;
           for(let previousIndex=0;previousIndex<memberIndex;previousIndex++){
             const previous=nameplates.get(team[previousIndex].id);
             if(!previous?.root||!previous.visible)continue;
             const previousWidth=previous.width||previous.root.offsetWidth,previousHeight=previous.height||previous.root.offsetHeight;
             if(candidateLeft<previous.x+previous.placedX+previousWidth/2+8&&candidateLeft+width>previous.x+previous.placedX-previousWidth/2-8&&candidateTop<previous.y+previous.placedY+8&&candidateTop+height>previous.y+previous.placedY-previousHeight-8){overlaps=true;break;}
           }
           if(!overlaps){entry.placedX=offsetX;entry.placedY=offsetY;placed=true;break;}
         }
         if(!placed){entry.placedX=0;entry.placedY=0;}
         entry.root.style.transform=`translate3d(${entry.x+entry.placedX}px,${entry.y+entry.placedY}px,0) translate(-50%,-100%)`;
       }
     }
   }
   const dt=Math.min(delta,0.05),points=path.current,position=object.position;
   const motion=workflow.current;
   if(motion.phase==="standing"){motion.timer-=dt;if(motion.timer<=0){motion.phase="moving";setWorkflowAnimation("Walk");}return;}
   if(motion.phase==="moving"||motion.phase==="returning"){
     if(cursor.current<points.length){const target=points[cursor.current],dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);if(distance<.16){cursor.current++;}else{const desired=Math.min(SPEED,Math.max(.3,distance*2.2));velocity.current+=(desired-velocity.current)*(1-Math.exp(-5*dt));const step=Math.min(distance,velocity.current*dt*speedMultiplier),dirX=dx/distance,dirZ=dz/distance;position.x+=dirX*step;position.z+=dirZ*step;forward.current.set(dirX,0,dirZ);rotation.current.setFromUnitVectors(modelForward.current,forward.current);object.quaternion.slerp(rotation.current,1-Math.exp(-8*dt));}return;}
     if(motion.phase==="returning"){position.lerp(seatRef.current,1-Math.exp(-8*dt));object.quaternion.slerp(seatedRotation,1-Math.exp(-8*dt));if(position.distanceToSquared(seatRef.current)>.0064)return;position.copy(seatRef.current);object.quaternion.copy(seatedRotation);if(project&&!simulation&&!motion.eventId.startsWith("sim-"))onHandoffAck(project.id,motion.eventId,agent.id,"arrived");motion.phase="waiting";setLifecycle(motion.kind.startsWith("incident-")?"Blocked":"Available");setWorkflowAnimation(motion.kind.startsWith("incident-")?"Idle":null);setWorkflowGesture(null);return;}
     if(motion.kind.endsWith("-talk")||motion.kind.endsWith("-listen")){if(motion.partner){forward.current.set(motion.partner[0]-position.x,0,motion.partner[2]-position.z).normalize();rotation.current.setFromUnitVectors(modelForward.current,forward.current);object.quaternion.slerp(rotation.current,1-Math.exp(-6*dt));}motion.phase="talking";motion.timer=1.2;setWorkflowAnimation("Idle");setWorkflowGesture(motion.kind.endsWith("-listen")?"Listen":motion.kind.startsWith("incident-")?"Present":"Talk");return;}
     if(motion.kind==="conference"){position.y=.1;object.lookAt(0,position.y,position.z);motion.phase="waiting";setLifecycle("Available");setWorkflowAnimation("Sit");setWorkflowGesture("Talk");return;}
     if(motion.kind==="workstation-visit"){motion.phase="waiting";setLifecycle("Available");setWorkflowAnimation("Idle");return;}
     motion.phase="waiting";if(motion.kind==="report"||motion.kind==="owner-decision"||motion.kind==="owner-chat"||motion.kind==="pm-return"){setLifecycle("Available");setWorkflowAnimation("Idle");setWorkflowGesture("Present");if(motion.kind==="owner-chat" && ownerChatRequest!==null)onOwnerChatArrival?.(agent.id,Number(motion.eventId.slice(11)),true);}else if(motion.kind==="incident-report"||motion.kind==="incident-return"){setLifecycle("Blocked");setWorkflowAnimation("Idle");setWorkflowGesture(null);}else{position.fromArray(anchors.seatPosition);object.quaternion.copy(seatedRotation);setLifecycle("Available");setWorkflowAnimation(null);setWorkflowGesture(null);}return;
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
 const latestSelfEvent=latestAgentEvent;
 const gesture:AgentGesture=latestAgentEvent?.type==="OwnerInteraction"?"Acknowledge":workflowGesture;
 const eventAnimation:AgentAnimation|null=latestSelfEvent?.type==="TaskStarted"?"Work":latestSelfEvent&&["TaskBlocked","TaskFailed","IncidentReported"].includes(latestSelfEvent.type)?"Idle":null;
 const animation:AgentAnimation=animationOverride??(workflowAnimation==="Sit"?"Sit":null)??(workflowAnimation==="Walk"?"Run":workflowAnimation==="Idle"?"Idle":executionState==="Running"?"Work":eventAnimation??workflowAnimation??(agent.lifecycleStatus==="Available"?"Sit":agent.lifecycleStatus==="Blocked"?"Idle":"Run"));
 return <group ref={group}><AgentCharacter role={agent.roleId} animation={animation} gesture={gesture}/></group>;
}

export default memo(AgentController);
