"use client";

import { memo, Suspense, useEffect, useMemo, useRef } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { AGENT_PLAYER_HEIGHT } from "@/lib/game-config";
import { AGENT_ROLE_REGISTRY, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";

const blobGeometry = new THREE.CircleGeometry(0.48, 12);
const blobMaterial = new THREE.MeshBasicMaterial({ color: "#26333a", transparent: true, opacity: 0.2, depthWrite: false });
const fallbackBody = new THREE.CapsuleGeometry(0.27, 0.65, 2, 6);
const fallbackHead = new THREE.SphereGeometry(0.22, 8, 6);
const fallbackMaterial = new THREE.MeshStandardMaterial({ color: "#345b67", roughness: 0.9 });

function LoadingShape(){return <group><mesh geometry={fallbackBody} material={fallbackMaterial} position={[0,0.6,0]}/><mesh geometry={fallbackHead} material={fallbackMaterial} position={[0,1.33,0]}/></group>;}

export type AgentGesture = "Talk" | "Listen" | "Present" | "Acknowledge" | null;

function LoadedAgent({role,animation,shadows,gesture}:{role:AgentRoleId;animation:AgentAnimation;shadows:boolean;gesture:AgentGesture}){
  const definition=AGENT_ROLE_REGISTRY[role];
  const {scene,animations}=useGLTF(definition.modelPath);
  const instance=useMemo(()=>scene.clone(true),[scene]);
  const {actions}=useAnimations(animations,instance);
  const gestureNodes=useRef<{head:THREE.Object3D|null;left:THREE.Object3D|null;right:THREE.Object3D|null}>({head:null,left:null,right:null});
  const gestureBase=useRef({headX:0,leftZ:0,rightZ:0});
  const gestureClock=useRef(0);
  const gestureWasActive=useRef(false);

  useEffect(()=>{
    const next=actions[animation]??actions.Idle;
    for(const action of Object.values(actions)) if(action&&action!==next) action.fadeOut(0.28);
    next?.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).fadeIn(0.28).play();
    const stopFaded=window.setTimeout(()=>{for(const action of Object.values(actions)) if(action&&action!==next) action.stop();},300);
    return ()=>window.clearTimeout(stopFaded);
  },[actions,animation]);
  useEffect(()=>{
    const nodes={head:instance.getObjectByName("Head")??null,left:instance.getObjectByName("Arm_L")??null,right:instance.getObjectByName("Arm_R")??null};
    gestureNodes.current=nodes;gestureBase.current={headX:nodes.head?.rotation.x??0,leftZ:nodes.left?.rotation.z??0,rightZ:nodes.right?.rotation.z??0};
  },[instance]);
  useEffect(()=>{
    instance.traverse((node)=>{if(node instanceof THREE.Mesh){node.castShadow=shadows;node.receiveShadow=false;}});
  },[instance,shadows]);
  useEffect(()=>()=>{for(const action of Object.values(actions)) action?.stop();},[actions]);
  useFrame((_,delta)=>{
    const nodes=gestureNodes.current,base=gestureBase.current;
    if(gesture===null){if(gestureWasActive.current){if(nodes.head)nodes.head.rotation.x=base.headX;if(nodes.left)nodes.left.rotation.z=base.leftZ;if(nodes.right)nodes.right.rotation.z=base.rightZ;gestureWasActive.current=false;}return;}
    gestureWasActive.current=true;
    gestureClock.current+=Math.min(delta,.05);
    const phase=gestureClock.current;
    const talk=gesture==="Talk"||gesture==="Present";
    const amplitude=talk?.12:.035;
    if(nodes.head)nodes.head.rotation.x=base.headX+Math.sin(phase*2.3)*.025;
    if(nodes.left)nodes.left.rotation.z=base.leftZ+Math.sin(phase*3.1)*amplitude;
    if(nodes.right)nodes.right.rotation.z=base.rightZ-Math.sin(phase*2.7+.7)*amplitude;
  });

  return <primitive object={instance}/>;
}

export type AgentCharacterProps={
  role:AgentRoleId;
  animation?:AgentAnimation;
  position?:[number,number,number];
  rotation?:[number,number,number];
  scale?:number;
  shadows?:boolean;
  gesture?:AgentGesture;
};

function AgentCharacter({role,animation="Idle",position=[0,0,0],rotation=[0,0,0],scale=1,shadows=false,gesture=null}:AgentCharacterProps){
  const definition=AGENT_ROLE_REGISTRY[role];
  return <group position={position} rotation={rotation} scale={AGENT_PLAYER_HEIGHT/definition.modelHeight*scale}>
    {!shadows&&<mesh geometry={blobGeometry} material={blobMaterial} rotation={[-Math.PI/2,0,0]} position={[0,0.015,0]}/>}
    <Suspense fallback={<LoadingShape/>}><LoadedAgent role={role} animation={animation} shadows={shadows} gesture={gesture}/></Suspense>
  </group>;
}

export default memo(AgentCharacter);
