"use client";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import type { Mesh } from "three";
export default function ProjectWarp({onOpen}: {onOpen?:()=>void}) {
 const ring=useRef<Mesh>(null);
 useFrame((_,dt)=>{if(ring.current)ring.current.rotation.z+=dt*.35;});
 return <group position={[7,2.3,7]} onClick={event=>{event.stopPropagation();onOpen?.();}}>
  <mesh ref={ring}><torusGeometry args={[1.8,.14,12,64]}/><meshStandardMaterial color="#55e7eb" emissive="#27b9da" emissiveIntensity={2}/></mesh>
  <mesh><circleGeometry args={[1.65,48]}/><meshBasicMaterial color="#28447d" transparent opacity={.6} side={2}/></mesh>
  <Text position={[0,2.5,0]} fontSize={.35} color="#b5ffff">PROJECT HUB</Text>
  <Text position={[0,-2.1,.05]} fontSize={.22} color="#23434a">Click the warp to change offices</Text>
 </group>;
}
