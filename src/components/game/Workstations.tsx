"use client";

import { memo, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import InstancedBoxes, { type BoxTransform } from "./InstancedBoxes";
import { WORKSTATION_LAYOUT } from "@/lib/game-config";

const wood = new THREE.MeshStandardMaterial({ color: "#B9804B", roughness: 0.72 });
const steel = new THREE.MeshStandardMaterial({ color: "#303845", roughness: 0.55, metalness: 0.32 });
const dark = new THREE.MeshStandardMaterial({ color: "#18232d", roughness: 0.62, metalness: 0.2 });
const cyan = new THREE.MeshBasicMaterial({ color: "#22D3EE", toneMapped: false });
const lampGlow = new THREE.MeshBasicMaterial({ color: "#FFD7A3", toneMapped: false });
const pad = new THREE.MeshBasicMaterial({ color: "#164454", toneMapped: false });
const leaf = new THREE.MeshStandardMaterial({ color: "#668b78", roughness: 0.9 });
const screenPlane = new THREE.PlaneGeometry(1, 1);
const roundedTop = new RoundedBoxGeometry(1, 1, 1, 2, 0.035);
const roundedSeat = new RoundedBoxGeometry(1, 1, 1, 2, 0.09);
const plantGeometry = new THREE.ConeGeometry(0.5, 0.9, 5);

const scaledBoxes = (builder: (x: number, z: number, s: number, executive: boolean) => BoxTransform[]): readonly BoxTransform[] =>
  WORKSTATION_LAYOUT.flatMap(({ x, z, scale, executive }) => builder(x, z, scale, executive).map(([px, py, pz, width, height, depth, rotationY = 0]) =>
    executive ? [2 * x - px, py, 2 * z - pz, width, height, depth, rotationY + Math.PI] as const : [px, py, pz, width, height, depth, rotationY] as const));

const tops = scaledBoxes((x,z,s)=>[[x,1.02,z,6.2*s,0.18,3.2*s]]);
const pedestals = scaledBoxes((x,z,s)=>[-2.55,2.55].map(dx=>[x+dx*s,0.46,z,0.64*s,0.84,2.45*s] as const));
const drawerLines = scaledBoxes((x,z,s)=>[-2.55,2.55].flatMap(dx=>[0.22,0.46,0.7].map(y=>[x+dx*s,y,z+1.245*s,0.3*s,0.035,0.025] as const)));
const edgeStrips = scaledBoxes((x,z,s)=>[[x,1.04,z+1.51*s,5.7*s,0.035,0.035]]);
const apron = scaledBoxes((x,z,s,executive)=>executive?[[x,0.8,z+1.47*s,5.7*s,0.36,0.12]]:[]);
const projectors = scaledBoxes((x,z,s)=>[[x,1.16,z-1.16*s,0.7*s,0.14,0.55*s]]);
const projectorLights = scaledBoxes((x,z,s)=>[[x,1.29,z-1.16*s,0.23*s,0.055,0.23*s]]);
const beams = scaledBoxes((x,z,s)=>[[x,1.43,z-1.16*s,0.035*s,0.32,0.035*s]]);
const keyboards = scaledBoxes((x,z,s)=>[[x,1.125,z+0.8*s,1.55*s,0.035,0.48*s]]);
const keyRows = scaledBoxes((x,z,s)=>[-0.11,0,0.11].map(dz=>[x,1.147,z+(0.8+dz)*s,1.22*s,0.012,0.018] as const));
const touchpads = scaledBoxes((x,z,s)=>[[x+1.35*s,1.12,z+0.8*s,0.58*s,0.035,0.46*s]]);
const lampBases = scaledBoxes((x,z,s)=>[[x-2.5*s,1.14,z+0.4*s,0.36*s,0.07,0.36*s]]);
const lampStems = scaledBoxes((x,z,s)=>[[x-2.5*s,1.39,z+0.4*s,0.055*s,0.48,0.055*s]]);
const lampHeads = scaledBoxes((x,z,s)=>[[x-2.5*s,1.65,z+0.23*s,0.34*s,0.07,0.18*s]]);
const plantPots = scaledBoxes((x,z,s)=>[[x+2.55*s,1.2,z-0.32*s,0.34*s,0.36,0.34*s]]);
const plantLeaves = scaledBoxes((x,z,s)=>[[x+2.55*s,1.52,z-0.32*s,0.32*s,0.55,0.32*s]]);
const seats = scaledBoxes((x,z,s)=>[[x,0.58,z+2.65*s,1.25*s,0.24,1.08*s]]);
const backs = scaledBoxes((x,z,s)=>[[x,1.23,z+3.16*s,1.12*s,1.18,0.23*s]]);
const chairAccents = scaledBoxes((x,z,s)=>[[x,1.24,z+3.285*s,0.42*s,0.035,0.025]]);
const armrests = scaledBoxes((x,z,s)=>[-0.76,0.76].map(dx=>[x+dx*s,0.88,z+2.65*s,0.12*s,0.1,0.92*s] as const));
const armSupports = scaledBoxes((x,z,s)=>[-0.76,0.76].map(dx=>[x+dx*s,0.73,z+2.65*s,0.1*s,0.24,0.12*s] as const));
const chairColumns = scaledBoxes((x,z,s)=>[[x,0.3,z+2.65*s,0.14*s,0.42,0.14*s]]);
const chairBases = scaledBoxes((x,z,s)=>Array.from({length:5},(_,i)=>[x,0.095,z+2.65*s,1.12*s,0.08,0.13*s,(Math.PI*2*i)/5] as const));
const wheels = scaledBoxes((x,z,s)=>Array.from({length:5},(_,i)=>{
  const angle=(Math.PI*2*i)/5; return [x+Math.sin(angle)*0.52*s,0.06,z+2.65*s+Math.cos(angle)*0.52*s,0.18*s,0.11,0.18*s] as const;
}));

type Display = { x:number; y:number; z:number; width:number; height:number };
const displays: readonly BoxTransform[] = scaledBoxes((x,z,s,executive)=>{
  const parts: Display[] = executive
    ? [{x:-2.35,y:1.75,z:-1.08,width:1.35,height:0.72},{x:2.35,y:1.75,z:-1.08,width:1.35,height:0.72}]
    : [{x:0,y:2.05,z:-1.12,width:1.95,height:1.02},{x:-1.63,y:1.85,z:-1.04,width:1.16,height:0.7},{x:1.63,y:1.85,z:-1.04,width:1.16,height:0.7}];
  return parts.map(p=>[x+p.x*s,p.y,z+p.z*s,p.width*s,p.height,1]);
});
const displayFrames: readonly BoxTransform[] = scaledBoxes((x,z,s,executive)=>{
  const parts: Display[] = executive
    ? [{x:-2.35,y:1.75,z:-1.08,width:1.35,height:0.72},{x:2.35,y:1.75,z:-1.08,width:1.35,height:0.72}]
    : [{x:0,y:2.05,z:-1.12,width:1.95,height:1.02},{x:-1.63,y:1.85,z:-1.04,width:1.16,height:0.7},{x:1.63,y:1.85,z:-1.04,width:1.16,height:0.7}];
  return parts.flatMap(p=>[
    [x+p.x*s,p.y+p.height/2,z+p.z*s,p.width*s,0.026,0.028] as const,
    [x+p.x*s,p.y-p.height/2,z+p.z*s,p.width*s,0.026,0.028] as const,
    [x+(p.x-p.width/2)*s,p.y,z+p.z*s,0.026,p.height,0.028] as const,
    [x+(p.x+p.width/2)*s,p.y,z+p.z*s,0.026,p.height,0.028] as const,
  ]);
});
const labels: readonly BoxTransform[] = scaledBoxes((x,z,s,executive)=>executive?[[x,0.8,z+1.535*s,2*s,0.3,0.035]]:[]);
const steelDetails: readonly BoxTransform[] = [...pedestals,...apron,...lampBases,...lampStems,...plantPots,...armrests,...armSupports,...chairColumns,...chairBases,...wheels,...labels];
const cyanDetails: readonly BoxTransform[] = [...drawerLines,...edgeStrips,...projectorLights,...beams,...displayFrames,...keyRows,...chairAccents];
const darkDetails: readonly BoxTransform[] = [...projectors];
const inputPads: readonly BoxTransform[] = [...keyboards,...touchpads];
const chairCushions: readonly BoxTransform[] = [...seats,...backs];

function makeInterfaceTexture() {
  if (typeof document === "undefined") return null;
  const canvas=document.createElement("canvas"); canvas.width=384; canvas.height=192;
  const ctx=canvas.getContext("2d"); if(!ctx) return null;
  ctx.fillStyle="rgba(7,24,40,.88)"; ctx.fillRect(0,0,384,192);
  ctx.fillStyle="#22d3ee"; ctx.fillRect(0,0,384,3);
  ctx.fillStyle="#7beaff"; ctx.font="bold 12px monospace"; ctx.fillText("AO / STUDIO     •     LIVE SYSTEMS",14,20);
  ctx.strokeStyle="rgba(34,211,238,.36)"; ctx.lineWidth=1;
  for(let y=30;y<184;y+=19){ctx.beginPath();ctx.moveTo(12,y);ctx.lineTo(372,y);ctx.stroke();}
  ctx.fillStyle="#79dfff"; ctx.font="11px monospace";
  ["01  const office = await create();","02  office.workspace.ready = true;","03  return focus({ mode: 'build' });","04  // systems nominal"].forEach((line,i)=>ctx.fillText(line,18,48+i*24));
  ctx.fillStyle="#33e6ff"; ctx.fillRect(294,45,63,4);
  [24,42,32,58,48,68,38].forEach((h,i)=>ctx.fillRect(296+i*9,132-h,5,h));
  ctx.fillStyle="#ffd7a3"; ctx.fillRect(292,153,66,3);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace; texture.anisotropy=1; return texture;
}

function makeLabelTexture(){
  if(typeof document==="undefined") return null;
  const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=64;
  const ctx=canvas.getContext("2d"); if(!ctx) return null;
  ctx.fillStyle="#071725";ctx.fillRect(0,0,512,64);ctx.fillStyle="#22d3ee";ctx.font="bold 34px Arial";ctx.fillText("</>",14,44);
  ctx.fillStyle="#fff";ctx.font="600 27px Arial";ctx.fillText("Admin Desk",90,42);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

function Workstations(){
  const displayMaterial=useMemo(()=>new THREE.MeshBasicMaterial({map:makeInterfaceTexture()??undefined,transparent:true,depthWrite:false,toneMapped:false,side:THREE.FrontSide}),[]);
  const labelMaterial=useMemo(()=>new THREE.MeshBasicMaterial({map:makeLabelTexture()??undefined,toneMapped:false}),[]);
  return <group>
    <InstancedBoxes boxes={tops} geometry={roundedTop} material={wood}/>
    <InstancedBoxes boxes={steelDetails} material={steel}/><InstancedBoxes boxes={cyanDetails} material={cyan}/>
    <InstancedBoxes boxes={displays} geometry={screenPlane} material={displayMaterial}/>
    <InstancedBoxes boxes={darkDetails} material={dark}/><InstancedBoxes boxes={inputPads} material={pad}/>
    <InstancedBoxes boxes={lampHeads} material={lampGlow}/><InstancedBoxes boxes={plantLeaves} geometry={plantGeometry} material={leaf}/>
    <InstancedBoxes boxes={chairCushions} geometry={roundedSeat} material={steel}/>
    <InstancedBoxes boxes={labels.map(([x,y,z,w,h,,rotationY])=>[x,y,z-0.008,w,h,1,rotationY] as const)} geometry={screenPlane} material={labelMaterial}/>
  </group>;
}

export default memo(Workstations);

export const FURNITURE_COLLIDERS = [{minX:-2.75,maxX:2.75,minZ:-11.25,maxZ:-4.75}, ...WORKSTATION_LAYOUT.flatMap(({x,z,scale,executive})=>[
  {
    minX:x-(executive?4.5:3.15)*scale,maxX:x+(executive?4.5:3.15)*scale,
    minZ:z-1.65*scale,maxZ:z+1.65*scale,
  },
  {
    minX:x-0.72*scale,maxX:x+0.72*scale,
    minZ:executive?z-3.52*scale:z+2.02*scale,maxZ:executive?z-2.02*scale:z+3.42*scale,
  },
])];
