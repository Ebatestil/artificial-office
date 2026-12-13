"use client";

import { memo, Suspense, useEffect, useMemo } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { AGENT_PLAYER_HEIGHT } from "@/lib/game-config";
import { AGENT_ROLE_REGISTRY, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";

const blobGeometry = new THREE.CircleGeometry(0.48, 12);
const blobMaterial = new THREE.MeshBasicMaterial({ color: "#26333a", transparent: true, opacity: 0.2, depthWrite: false });
const fallbackBody = new THREE.CapsuleGeometry(0.27, 0.65, 2, 6);
const fallbackHead = new THREE.SphereGeometry(0.22, 8, 6);
const fallbackMaterial = new THREE.MeshStandardMaterial({ color: "#345b67", roughness: 0.9 });

function LoadingShape(){return <group><mesh geometry={fallbackBody} material={fallbackMaterial} position={[0,0.6,0]}/><mesh geometry={fallbackHead} material={fallbackMaterial} position={[0,1.33,0]}/></group>;}

function LoadedAgent({role,animation,shadows}:{role:AgentRoleId;animation:AgentAnimation;shadows:boolean}){
  const definition=AGENT_ROLE_REGISTRY[role];
  const {scene,animations}=useGLTF(definition.modelPath);
  const instance=useMemo(()=>scene.clone(true),[scene]);
  const {actions}=useAnimations(animations,instance);

  useEffect(()=>{
    const next=actions[animation]??actions.Idle;
    for(const action of Object.values(actions)) if(action&&action!==next) action.fadeOut(0.28);
    next?.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).fadeIn(0.28).play();
    const stopFaded=window.setTimeout(()=>{for(const action of Object.values(actions)) if(action&&action!==next) action.stop();},300);
    return ()=>window.clearTimeout(stopFaded);
  },[actions,animation]);
  useEffect(()=>{
    instance.traverse((node)=>{if(node instanceof THREE.Mesh){node.castShadow=shadows;node.receiveShadow=false;}});
  },[instance,shadows]);
  useEffect(()=>()=>{for(const action of Object.values(actions)) action?.stop();},[actions]);

  return <primitive object={instance}/>;
}

export type AgentCharacterProps={
  role:AgentRoleId;
  animation?:AgentAnimation;
  position?:[number,number,number];
  rotation?:[number,number,number];
  scale?:number;
  shadows?:boolean;
};

function AgentCharacter({role,animation="Idle",position=[0,0,0],rotation=[0,0,0],scale=1,shadows=false}:AgentCharacterProps){
  const definition=AGENT_ROLE_REGISTRY[role];
  return <group position={position} rotation={rotation} scale={AGENT_PLAYER_HEIGHT/definition.modelHeight*scale}>
    {!shadows&&<mesh geometry={blobGeometry} material={blobMaterial} rotation={[-Math.PI/2,0,0]} position={[0,0.015,0]}/>}
    <Suspense fallback={<LoadingShape/>}><LoadedAgent role={role} animation={animation} shadows={shadows}/></Suspense>
  </group>;
}

export default memo(AgentCharacter);
