"use client";

import { memo } from "react";
import * as THREE from "three";
import InstancedBoxes, { type BoxTransform } from "./InstancedBoxes";

const deskMaterial = new THREE.MeshStandardMaterial({ color: "#bd9b70", roughness: 0.76 });
const frameMaterial = new THREE.MeshStandardMaterial({ color: "#344f52", roughness: 0.55, metalness: 0.25 });
const screenMaterial = new THREE.MeshStandardMaterial({ color: "#203b42", roughness: 0.45, metalness: 0.2 });
const hologramMaterial = new THREE.MeshStandardMaterial({ color: "#78f3eb", emissive: "#18bac8", emissiveIntensity: 0.85, roughness: 0.38, metalness: 0.05 });
const detailMaterial = new THREE.MeshStandardMaterial({ color: "#d5fff6", emissive: "#50d9dc", emissiveIntensity: 1.15, roughness: 0.4 });

const desks: BoxTransform[] = [];
for (const z of [-14, -22, -30]) for (const x of [-6, 6]) desks.push([x, 0.83, z, 3.2, 0.16, 1.45]);
const legs: readonly BoxTransform[] = desks.flatMap(([x, , z]) => [
  [x - 1.35, 0.41, z, 0.14, 0.82, 1.12], [x + 1.35, 0.41, z, 0.14, 0.82, 1.12],
]);
const screenFrames: readonly BoxTransform[] = desks.map(([x, , z]) => [x, 1.53, z - 0.38, 1.38, 0.92, 0.1]);
const screenPanels: readonly BoxTransform[] = desks.map(([x, , z]) => [x, 1.55, z - 0.32, 1.19, 0.69, 0.018]);
const readouts: readonly BoxTransform[] = desks.flatMap(([x, , z]) => [
  [x - 0.24, 1.68, z - 0.305, 0.43, 0.035, 0.012], [x + 0.28, 1.68, z - 0.305, 0.34, 0.035, 0.012],
  [x - 0.17, 1.45, z - 0.305, 0.12, 0.15, 0.012], [x + 0.03, 1.49, z - 0.305, 0.12, 0.23, 0.012], [x + 0.23, 1.52, z - 0.305, 0.12, 0.29, 0.012],
]);

function HologramDesk() {
  return <group>
    <InstancedBoxes boxes={desks} material={deskMaterial} />
    <InstancedBoxes boxes={legs} material={frameMaterial} />
    <InstancedBoxes boxes={screenFrames} material={screenMaterial} />
    <InstancedBoxes boxes={screenPanels} material={hologramMaterial} />
    <InstancedBoxes boxes={readouts} material={detailMaterial} />
  </group>;
}

export default memo(HologramDesk);
