"use client";

import { memo, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EXECUTIVE_CHAIR_SEAT, GAME_CONFIG } from "@/lib/game-config";

type Props = { target: React.RefObject<THREE.Group | null>; inputActive: React.RefObject<boolean>; suspended: React.RefObject<boolean>; seated: boolean; sensitivity: number };

export default memo(function CameraController({ target, inputActive, suspended, seated, sensitivity }: Props) {
  const { camera, gl } = useThree();
  const spherical = useRef(new THREE.Spherical(GAME_CONFIG.cameraDistance, 1.3, Math.PI * 0.12));
  const goal = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const cameraOffset = useRef(new THREE.Vector3(0, GAME_CONFIG.cameraHeight, 0));
  const lookOffset = useRef(new THREE.Vector3());
  const lookHeight = useRef(new THREE.Vector3(0, 1.65, 0));
  const dragging = useRef(false);
  const fallback = useRef(false);
  const wasLocked = useRef(false);
  const last = useRef({ x: 0, y: 0 });
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  useEffect(() => {
    const element = gl.domElement;
    const clearControls = () => window.dispatchEvent(new Event("game-input-clear"));
    const setFallback = () => {
      if (suspended.current) return;
      fallback.current = true;
      inputActive.current = true;
    };
    const down = (event: PointerEvent) => {
      if (suspended.current || event.target !== element || event.button !== 0 || document.pointerLockElement === element) return;
      dragging.current = true;
      last.current = { x: event.clientX, y: event.clientY };
      try {
        if (!element.requestPointerLock) { setFallback(); return; }
        const result = element.requestPointerLock();
        if (result && typeof result.then === "function") result.catch(setFallback);
      } catch { setFallback(); }
    };
    const move = (event: MouseEvent) => {
      if (suspended.current) return;
      let dx = 0; let dy = 0;
      if (document.pointerLockElement === element) {
        dx = event.movementX; dy = event.movementY;
      } else if (fallback.current && dragging.current) {
        dx = event.clientX - last.current.x; dy = event.clientY - last.current.y;
        last.current = { x: event.clientX, y: event.clientY };
      } else return;
      spherical.current.theta -= dx * sensitivityRef.current;
      spherical.current.phi = THREE.MathUtils.clamp(spherical.current.phi - dy * sensitivityRef.current, 0.45, 1.42);
    };
    const up = () => { dragging.current = false; };
    const lockChange = () => {
      const locked = document.pointerLockElement === element;
      if (locked) {
        fallback.current = false;
        dragging.current = false;
        inputActive.current = !suspended.current;
        if (suspended.current) document.exitPointerLock();
      } else if (wasLocked.current) {
        inputActive.current = false;
        fallback.current = false;
        clearControls();
      }
      wasLocked.current = locked;
    };
    const lockError = () => setFallback();
    const outsideDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target) && document.pointerLockElement !== element && fallback.current) {
        inputActive.current = false;
        dragging.current = false;
        clearControls();
      }
    };
    const blur = () => { inputActive.current = false; dragging.current = false; clearControls(); };
    const visibility = () => { if (document.hidden) blur(); };
    const wheel = (event: WheelEvent) => {
      if (suspended.current) return;
      event.preventDefault();
      spherical.current.radius = THREE.MathUtils.clamp(spherical.current.radius + event.deltaY * 0.008, GAME_CONFIG.minZoom, GAME_CONFIG.maxZoom);
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    document.addEventListener("pointerlockchange", lockChange);
    document.addEventListener("pointerlockerror", lockError);
    element.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointerdown", outsideDown);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("pointerlockchange", lockChange);
      document.removeEventListener("pointerlockerror", lockError);
      element.removeEventListener("wheel", wheel);
      window.removeEventListener("pointerdown", outsideDown);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
      if (document.pointerLockElement === element) document.exitPointerLock();
    };
  }, [gl, inputActive, suspended]);

  useFrame((_, delta) => {
    if (!target.current || suspended.current) return;
    const dt = Math.min(delta, 0.05);
    const focus = target.current.position;
    if (seated) goal.current.set(EXECUTIVE_CHAIR_SEAT[0] + 2.5, 3.5, EXECUTIVE_CHAIR_SEAT[2] - 1.1);
    else goal.current.setFromSpherical(spherical.current).add(focus).add(cameraOffset.current);
    camera.position.lerp(goal.current, 1 - Math.exp(-5 * dt));
    look.current.lerp(seated ? lookOffset.current.set(0, 1.6, -17) : lookOffset.current.copy(focus).add(lookHeight.current), 1 - Math.exp(-8 * dt));
    camera.lookAt(look.current);
  });
  return null;
});
