"use client";

import { memo } from "react";
import * as THREE from "three";
import InstancedBoxes, { type BoxTransform } from "./InstancedBoxes";
import { OFFICE } from "@/lib/game-config";

const ground = new THREE.PlaneGeometry(OFFICE.groundSize, OFFICE.groundSize);
const groundMaterial = new THREE.MeshStandardMaterial({ color: "#D8DCD8", roughness: 0.96 });
const approachMaterial = new THREE.MeshStandardMaterial({ color: OFFICE.colors.tileA, roughness: 0.82 });
const pathMaterial = new THREE.MeshStandardMaterial({ color: "#c9cbc5", roughness: 0.92 });
const planterMaterial = new THREE.MeshStandardMaterial({ color: OFFICE.colors.steel, roughness: 0.82 });
const benchMaterial = new THREE.MeshStandardMaterial({ color: OFFICE.colors.wood, roughness: 0.78 });
const plantMaterial = new THREE.MeshStandardMaterial({ color: "#648779", roughness: 0.9 });
const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#806348", roughness: 1 });
const approach: readonly BoxTransform[] = [[0, -0.012, 7, OFFICE.walkwayWidth, 0.05, 14]];
const paths: readonly BoxTransform[] = [
  [0,-0.025,7,46,0.04,19],[-23,-0.014,-15,3,0.05,30],[23,-0.014,-15,3,0.05,30],
];
const planters: readonly BoxTransform[] = [-5,-25].flatMap(z=>[-24,24].map(x=>[x,0.38,z,2.8,0.76,2.8] as const));
const planterPlants: readonly BoxTransform[] = [-5,-25].flatMap(z=>[-24,24].flatMap(x=>[[-0.45,0.85], [0.45,0.8]].map(([dx,h])=>[x+dx,h,z,1,1.2,1] as const)));
const benchSeats: readonly BoxTransform[] = [-12,12].map(x=>[x,0.48,5,3.4,0.18,0.7]);
const benchLegs: readonly BoxTransform[] = [-12,12].flatMap(x=>[x-1.25, x+1.25].map(lx=>[lx,0.23,5,0.16,0.46,0.52] as const));
const treePositions = [-5,-25].flatMap(z=>[-33,33].map(x=>[x,z] as const));
const trunks: readonly BoxTransform[] = treePositions.map(([x,z])=>[x,1.35,z,1,2.7,1]);
const crowns: readonly BoxTransform[] = treePositions.map(([x,z])=>[x,3.7,z,1,1,1]);
const trunkGeometry = new THREE.CylinderGeometry(0.15,0.23,1,5);
const crownGeometry = new THREE.ConeGeometry(1.65,3.2,6);
const shrubGeometry = new THREE.ConeGeometry(0.55,1.1,5);

function Exterior() {
  return <group>
    <mesh geometry={ground} material={groundMaterial} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -8]} />
    <InstancedBoxes boxes={paths} material={pathMaterial} />
    <InstancedBoxes boxes={approach} material={approachMaterial} />
    <InstancedBoxes boxes={planters} material={planterMaterial} />
    <InstancedBoxes boxes={planterPlants} geometry={shrubGeometry} material={plantMaterial} />
    <InstancedBoxes boxes={benchSeats} material={benchMaterial} />
    <InstancedBoxes boxes={benchLegs} material={planterMaterial} />
    <InstancedBoxes boxes={trunks} geometry={trunkGeometry} material={trunkMaterial} />
    <InstancedBoxes boxes={crowns} geometry={crownGeometry} material={plantMaterial} />
  </group>;
}

export default memo(Exterior);
