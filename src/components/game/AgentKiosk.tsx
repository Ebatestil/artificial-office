"use client";

import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { AGENT_KIOSK, OFFICE } from "@/lib/game-config";

const bodyGeometry = new RoundedBoxGeometry(1.55, 1.38, 0.58, 3, 0.09);
const baseGeometry = new RoundedBoxGeometry(1.82, 0.22, 1.22, 3, 0.09);
const postGeometry = new RoundedBoxGeometry(0.36, 0.72, 0.36, 3, 0.07);
const screenFrameGeometry = new RoundedBoxGeometry(1.27, 1.04, 0.07, 3, 0.055);
const screenGeometry = new THREE.PlaneGeometry(1.16, 0.91);
const labelGeometry = new THREE.PlaneGeometry(1.18, 0.22);
const accentGeometry = new THREE.BoxGeometry(0.055, 0.68, 0.035);
const steel = new THREE.MeshStandardMaterial({ color: OFFICE.colors.steel, roughness: 0.46, metalness: 0.45 });
const cyan = new THREE.MeshBasicMaterial({ color: OFFICE.colors.cyan, toneMapped: false });

function createTexture(label: boolean) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = label ? 512 : 512;
  canvas.height = label ? 96 : 400;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#071522";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#22D3EE";
  context.fillRect(0, 0, canvas.width, 5);
  if (label) {
    context.font = "bold 34px monospace";
    context.fillText("</>", 18, 62);
    context.font = "bold 27px Arial, sans-serif";
    context.fillStyle = "#EDF9FF";
    context.fillText("AI AGENT KIOSK", 106, 59);
  } else {
    context.fillStyle = "#22D3EE";
    context.font = "bold 54px monospace";
    context.fillText("</>", 28, 78);
    context.fillStyle = "#8CEEFF";
    context.font = "bold 22px monospace";
    context.fillText("FRIES'S OFFICE / TERMINAL", 28, 123);
    context.fillStyle = "#F5FBFF";
    context.font = "600 34px Arial, sans-serif";
    context.fillText("Create & Manage", 28, 190);
    context.fillText("Your Team", 28, 232);
    context.strokeStyle = "rgba(34,211,238,.55)";
    context.strokeRect(28, 270, 440, 76);
    context.fillStyle = "#22D3EE";
    context.fillRect(48, 294, 22, 22);
    context.fillStyle = "#D9F8FF";
    context.font = "20px monospace";
    context.fillText("OPEN AGENT MANAGEMENT", 88, 308);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 1;
  return texture;
}

function AgentKiosk() {
  const screenTexture = useMemo(() => createTexture(false), []);
  const labelTexture = useMemo(() => createTexture(true), []);
  const screenMaterial = useMemo(() => new THREE.MeshBasicMaterial({ map: screenTexture ?? undefined, toneMapped: false }), [screenTexture]);
  const labelMaterial = useMemo(() => new THREE.MeshBasicMaterial({ map: labelTexture ?? undefined, toneMapped: false }), [labelTexture]);
  useEffect(() => () => { screenTexture?.dispose(); labelTexture?.dispose(); screenMaterial.dispose(); labelMaterial.dispose(); }, [screenTexture, labelTexture, screenMaterial, labelMaterial]);

  return <group position={AGENT_KIOSK.position} rotation={[0, Math.PI / 2, 0]}>
    <mesh geometry={baseGeometry} material={steel} position={[0, 0.12, 0]} />
    <mesh geometry={postGeometry} material={steel} position={[0, 0.55, 0]} />
    <mesh geometry={bodyGeometry} material={steel} position={[0, 1.35, 0]} />
    <mesh geometry={screenFrameGeometry} material={cyan} position={[0, 1.64, 0.316]} rotation={[-0.17, 0, 0]} />
    <mesh geometry={screenGeometry} material={screenMaterial} position={[0, 1.64, 0.36]} rotation={[-0.17, 0, 0]} />
    <mesh geometry={labelGeometry} material={labelMaterial} position={[0, 0.84, 0.296]} />
    <mesh geometry={accentGeometry} material={cyan} position={[-0.71, 1.31, 0.3]} />
    <mesh geometry={accentGeometry} material={cyan} position={[0.71, 1.31, 0.3]} />
  </group>;
}

export default memo(AgentKiosk);
