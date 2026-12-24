"use client";
import { memo } from "react";
import { Text } from "@react-three/drei";
const seats = [[-3.8,-6],[-3.8,-8],[-3.8,-10],[3.8,-6],[3.8,-8],[3.8,-10]];
function ConferenceRoom() {
 return <group>
  <mesh position={[0,0.025,-8]}><boxGeometry args={[10,.05,9]}/><meshStandardMaterial color="#517f80" roughness={.9}/></mesh>
  <mesh position={[0,1,-8]}><boxGeometry args={[5.5,.18,6.5]}/><meshStandardMaterial color="#946f49" roughness={.65}/></mesh>
  {[-2,2].map(x=><mesh key={x} position={[x,.5,-8]}><boxGeometry args={[.18,1,4.5]}/><meshStandardMaterial color="#233743"/></mesh>)}
  {seats.map(([x,z],i)=><group key={i} position={[x,0,z]} rotation={[0,x<0?Math.PI/2:-Math.PI/2,0]}>
   <mesh position={[0,.55,0]}><boxGeometry args={[1.1,.2,1.1]}/><meshStandardMaterial color="#244454"/></mesh>
   <mesh position={[0,1.05,-.5]}><boxGeometry args={[1.1,1,.14]}/><meshStandardMaterial color="#244454"/></mesh>
  </group>)}
  <mesh position={[0,2,-12.3]}><boxGeometry args={[6,2.5,.12]}/><meshStandardMaterial color="#102b3a"/></mesh>
  <Text position={[0,2.35,-12.2]} fontSize={.35} color="#91f0ed" anchorX="center">CONFERENCE ROOM</Text>
  <Text position={[0,1.6,-12.2]} fontSize={.22} color="#d2e8ec" anchorX="center">Plan together · Build together</Text>
  {[-5,5].map(x=><mesh key={x} position={[x,1.4,-8]}><boxGeometry args={[.08,2.8,8]}/><meshStandardMaterial color="#a3d8db" transparent opacity={.12} depthWrite={false}/></mesh>)}
 </group>;
}
export default memo(ConferenceRoom);
