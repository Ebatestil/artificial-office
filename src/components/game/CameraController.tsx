"use client";

import { memo, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GAME_CONFIG } from "@/lib/game-config";

export default memo(function CameraController({ target }: { target: React.RefObject<THREE.Group | null> }) {
  const { camera, gl } = useThree();
  const spherical = useRef(new THREE.Spherical(GAME_CONFIG.cameraDistance, 1.3, Math.PI * 0.12));
  const goal = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const cameraOffset = useRef(new THREE.Vector3(0, GAME_CONFIG.cameraHeight, 0));
  const lookOffset = useRef(new THREE.Vector3(0, 1.65, 0));
  const lookHeight = useRef(new THREE.Vector3(0, 1.65, 0));
  const dragging = useRef(false);
  const last = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const element = gl.domElement;
    const down = (e: PointerEvent) => { if (e.button === 0) { dragging.current = true; last.current = { x: e.clientX, y: e.clientY }; element.setPointerCapture(e.pointerId); } };
    const move = (e: PointerEvent) => {
      if (!dragging.current) return;
      spherical.current.theta -= (e.clientX - last.current.x) * 0.006;
      spherical.current.phi = THREE.MathUtils.clamp(spherical.current.phi - (e.clientY - last.current.y) * 0.005, 0.45, 1.42);
      last.current = { x: e.clientX, y: e.clientY };
    };
    const up = () => { dragging.current = false; };
    const wheel = (e: WheelEvent) => { spherical.current.radius = THREE.MathUtils.clamp(spherical.current.radius + e.deltaY * 0.008, GAME_CONFIG.minZoom, GAME_CONFIG.maxZoom); };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("wheel", wheel, { passive: true });
    return () => { element.removeEventListener("pointerdown", down); element.removeEventListener("pointermove", move); element.removeEventListener("pointerup", up); element.removeEventListener("pointercancel", up); element.removeEventListener("wheel", wheel); };
  }, [gl]);

  useFrame((_, delta) => {
    if (!target.current) return;
    const dt = Math.min(delta, 0.05);
    const focus = target.current.position;
    goal.current.setFromSpherical(spherical.current).add(focus).add(cameraOffset.current);
    camera.position.lerp(goal.current, 1 - Math.exp(-5 * dt));
    look.current.lerp(lookOffset.current.copy(focus).add(lookHeight.current), 1 - Math.exp(-8 * dt));
    camera.lookAt(look.current);
  });
  return null;
});
