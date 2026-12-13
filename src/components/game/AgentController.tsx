"use client";

import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import AgentCharacter from "./AgentCharacter";
import { AGENT_ROLE_REGISTRY, type AgentAnimation } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, getWorkstationAnchors } from "@/lib/game-config";
import { findAgentRoute, getApproachPoint, type Point2 } from "@/lib/agents/agent-navigation";
import type { AgentRecord, AgentLifecycleStatus } from "@/lib/agents/agent-registry";
import type { ExecutionState } from "@/lib/agents/execution-types";

type Props={agent:AgentRecord;index:number;spawned:boolean;executionState:ExecutionState;onStatus:(id:string,status:AgentLifecycleStatus)=>void;onDeparted:(id:string)=>void};
const SPEED=2.15;
const spawnFor=(index:number):[number,number,number]=>[-9.5+(index%3)*1.15,0,9.5+Math.floor(index/3)*1.3];
const toVector=(p:Point2)=>new THREE.Vector3(p.x,0,p.z);

function AgentController({agent,index,spawned,executionState,onStatus,onDeparted}:Props){
 const group=useRef<THREE.Group>(null),path=useRef<THREE.Vector3[]>([]),cursor=useRef(0),status=useRef<AgentLifecycleStatus>(spawned?"Arriving":"Available");
 const stage=useRef<"approach"|"chair-side"|"seat"|"seated"|"relocate-side"|"exit-side"|"exit"|"done">(spawned?"approach":"seated");
 const activeWorkstation=useRef(agent.workstationId),initialized=useRef(false),wait=useRef(0),entryDelay=useRef(index*0.65);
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
   if(stage.current==="approach"&&spawned&&entryDelay.current>0){entryDelay.current=Math.max(0,entryDelay.current-dt);return;}
   if(cursor.current<points.length){
     const target=points[cursor.current],dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);
     if(distance<0.15){cursor.current++;return;}
     const step=Math.min(distance,SPEED*dt),dirX=dx/distance,dirZ=dz/distance;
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
 const animation:AgentAnimation=executionState==="Running"?"Work":agent.lifecycleStatus==="Available"?"Sit":agent.lifecycleStatus==="Blocked"?"Idle":"Walk";
 return <group ref={group}><AgentCharacter role={agent.roleId} animation={animation}/><Html position={[0,2.25,0]} center distanceFactor={12} occlude={false} zIndexRange={[10,0]} style={{pointerEvents:"none",whiteSpace:"nowrap"}}><div className="rounded-md border border-white/15 bg-[#071321]/90 px-2 py-1 text-center shadow-lg"><div style={{color:role.signatureColor}} className="text-[11px] font-semibold">{agent.name}</div><div className="text-[9px] text-slate-300">{role.displayName} · {agent.lifecycleStatus}</div><div className="text-[8px] text-slate-500">{executionState}</div></div></Html></group>;
}

export default memo(AgentController);
