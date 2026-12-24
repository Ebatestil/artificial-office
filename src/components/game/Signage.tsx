"use client";

import { memo, useMemo } from "react";
import * as THREE from "three";
import { OFFICE } from "@/lib/game-config";

const plaque = new THREE.BoxGeometry(13.5, 2.2, 0.28);
const faceGeometry = new THREE.PlaneGeometry(12.9, 2.05);
const symbolGeometry = new THREE.BoxGeometry(1.55, 0.09, 0.06);
const hangerGeometry = new THREE.BoxGeometry(0.14, 1.2, 0.16);
const backingMaterial = new THREE.MeshStandardMaterial({ color: OFFICE.colors.sign, roughness: 0.55, metalness: 0.32 });
const cyanMaterial = new THREE.MeshBasicMaterial({ color: OFFICE.colors.cyan, toneMapped: false });

function Signage({name = "Admin Office"}: {name?:string}) {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 1350;
    canvas.height = 220;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#22D3EE";
    context.font = "700 118px Arial, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("</>", 154, 112);
    context.fillStyle = "#FFFFFF";
    context.font = "600 104px Arial, sans-serif";
    context.textAlign = "left";
    context.fillText(name, 300, 112, 1000);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 2;
    return map;
  }, [name]);
  const faceMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    color: "#ffffff", map: texture ?? undefined, transparent: true, alphaTest: 0.03, toneMapped: false,
  }), [texture]);

  return <group position={[0, 5.9, 0.42]}>
    <mesh geometry={plaque} material={backingMaterial} />
    <mesh geometry={hangerGeometry} material={backingMaterial} position={[-5.8, 2.2, 0]} scale={[1, 1.8, 1]} />
    <mesh geometry={hangerGeometry} material={backingMaterial} position={[5.8, 2.2, 0]} scale={[1, 1.8, 1]} />
    <mesh geometry={faceGeometry} material={faceMaterial} position={[0, 0, 0.15]} />
    <mesh geometry={symbolGeometry} material={cyanMaterial} position={[0, -1.12, 0.17]} scale={[8.7, 1, 1]} />
  </group>;
}

export default memo(Signage);
