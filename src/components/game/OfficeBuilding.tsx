"use client";

import { memo } from "react";
import * as THREE from "three";
import InstancedBoxes, { type BoxTransform } from "./InstancedBoxes";
import Signage from "./Signage";
import Workstations from "./Workstations";
import { OFFICE } from "@/lib/game-config";

const steel = new THREE.MeshStandardMaterial({ color: OFFICE.colors.steel, roughness: 0.62, metalness: 0.35 });
const wood = new THREE.MeshStandardMaterial({ color: OFFICE.colors.wood, roughness: 0.78 });
const cyan = new THREE.MeshBasicMaterial({ color: OFFICE.colors.cyan, toneMapped: false });
const warm = new THREE.MeshBasicMaterial({ color: OFFICE.colors.warm, toneMapped: false });
const glass = new THREE.MeshStandardMaterial({ color: OFFICE.colors.glass, roughness: 0.3, metalness: 0.04, transparent: true, opacity: 0.16, depthWrite: false });
const tileA = new THREE.MeshStandardMaterial({ color: OFFICE.colors.tileA, roughness: 0.88 });
const tileB = new THREE.MeshStandardMaterial({ color: OFFICE.colors.tileB, roughness: 0.88 });
const entryTile = new THREE.MeshStandardMaterial({ color: "#bcb7ad", roughness: 0.82 });
const floor = new THREE.BoxGeometry(40, 0.18, 30);
const frame: readonly BoxTransform[] = [
  [-19.5,5,-15,1,10,1],[-10,5,-15,0.72,10,0.72],[10,5,-15,0.72,10,0.72],[19.5,5,-15,1,10,1],
  [-15,5,0,0.72,10,0.72],[-10,5,0,0.72,10,0.72],[-5.4,5,0,0.55,10,0.72],[5.4,5,0,0.55,10,0.72],[10,5,0,0.72,10,0.72],[15,5,0,0.72,10,0.72],
  [-5.9,4.8,0.32,0.16,9.6,0.56],[5.9,4.8,0.32,0.16,9.6,0.56],[0,9.45,0.32,12,0.2,0.56],
  [-15,5,-30,0.72,10,0.72],[0,5,-30,0.72,10,0.72],[15,5,-30,0.72,10,0.72],
  [0,9.55,-15,41,0.72,31],[-19.7,5,-15,0.48,0.6,30],[19.7,5,-15,0.48,0.6,30],
  [-14,5.25,-15,11,0.35,0.4],[14,5.25,-15,11,0.35,0.4],
  [-14,5.45,-15,0.12,0.35,21],[14,5.45,-15,0.12,0.35,21],
];
const accents: readonly BoxTransform[] = [-19.5,-10,10,19.5].map(x=>[x,5.15,-15,0.12,8.7,0.13]);
const lights: readonly BoxTransform[] = [-11,-15,-19,-23,-27].map(z=>[0,9.02,z,30,0.07,0.12]);
const slatBoxes: readonly BoxTransform[] = Array.from({length:61},(_,i)=>[-19.5+i*0.65,9.03,-15,0.13,0.16,29]);
const sideGlass: readonly BoxTransform[] = [
  [-19.72,4.5,-5,0.08,8.8,10],[-19.72,4.5,-25,0.08,8.8,10],
  [19.72,4.5,-5,0.08,8.8,10],[19.72,4.5,-25,0.08,8.8,10],
];
const frontGlass: readonly BoxTransform[] = [-17.5,-12.5,-7.5,7.5,12.5,17.5].map(x=>[x,4.5,-0.08,4.1,8.8,0.08]);
const backGlass: readonly BoxTransform[] = [-17.5,-8.8,-4.4,4.4,8.8,17.5].map(x=>[x,4.5,-29.92,3.8,8.8,0.08]);
const tiles: readonly BoxTransform[] = Array.from({length:70},(_,i)=>{
 const col=i%10,row=Math.floor(i/10); return [-18+col*4,-0.005,-28+row*4,3.96,0.035,3.96] as const;
});
const entryZone: readonly BoxTransform[] = [[0,0.018,-2.5,8,0.025,5]];

function OfficeBuilding({ shadows, overview = false, officeName = "Admin Office" }: { shadows:boolean; overview?:boolean; officeName?:string }) {
 return <group>
  <mesh geometry={floor} material={tileA} position={[0,-0.1,-15]} receiveShadow={shadows}/>
  <InstancedBoxes boxes={tiles} material={tileB}/>
  <InstancedBoxes boxes={entryZone} material={entryTile}/>
  <InstancedBoxes boxes={overview ? frame.filter(([,y]) => y < 9) : frame} material={steel} shadows={shadows}/>
  <InstancedBoxes boxes={accents} material={cyan}/>
  {!overview && <InstancedBoxes boxes={slatBoxes} material={wood}/>}
  {!overview && <InstancedBoxes boxes={lights} material={warm}/>}
  <InstancedBoxes boxes={[...sideGlass,...frontGlass,...backGlass]} material={glass}/>
  <Signage name={officeName} />
  <Workstations />
 </group>;
}
export default memo(OfficeBuilding);
