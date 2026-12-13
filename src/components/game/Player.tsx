"use client";

import { forwardRef, memo, useImperativeHandle, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GAME_CONFIG, INITIAL_POSITION, INITIAL_YAW, OFFICE } from "@/lib/game-config";
import { usePlayerControls } from "@/hooks/usePlayerControls";
import CharacterModel from "./CharacterModel";

const Player = memo(forwardRef<THREE.Group, { resetToken: number; onPosition: (position: [number, number, number]) => void; shadows: boolean }>(function Player({ resetToken, onPosition, shadows }, forwardedRef) {
  const group = useRef<THREE.Group>(null);
  useImperativeHandle(forwardedRef, () => group.current as THREE.Group, []);
  const keys = usePlayerControls();
  const speed = useRef(0);
  const velocity = useRef(new THREE.Vector3());
  const desired = useRef(new THREE.Vector3());
  const lastPosition = useRef(new THREE.Vector3());
  const reportTimer = useRef(0);
  const targetQuaternion = useRef(new THREE.Quaternion());
  const orientationForward = useRef(new THREE.Vector3());
  const facing = useRef(new THREE.Vector3());
  const cameraForward = useRef(new THREE.Vector3());
  const cameraRight = useRef(new THREE.Vector3());

  useFrame(({ camera }, delta) => {
    if (!group.current) return;
    const dt = Math.min(delta, 0.05);
    camera.getWorldDirection(cameraForward.current);
    cameraForward.current.y = 0;
    cameraForward.current.normalize();
    cameraRight.current.set(-cameraForward.current.z, 0, cameraForward.current.x);
    desired.current.set(0, 0, 0);
    const pressed = keys.current;
    if (pressed.forward) desired.current.add(cameraForward.current);
    if (pressed.backward) desired.current.sub(cameraForward.current);
    if (pressed.right) desired.current.add(cameraRight.current);
    if (pressed.left) desired.current.sub(cameraRight.current);
    const hasInput = desired.current.lengthSq() > 0;
    if (hasInput) desired.current.normalize().multiplyScalar(pressed.run ? GAME_CONFIG.playerRunSpeed : GAME_CONFIG.playerSpeed);
    velocity.current.lerp(desired.current, 1 - Math.exp(-GAME_CONFIG.acceleration * dt));
    speed.current = velocity.current.length();
    const previousX = group.current.position.x;
    const previousZ = group.current.position.z;
    group.current.position.addScaledVector(velocity.current, dt);
    const position = group.current.position;
    const insideDepth = position.z < OFFICE.frontZ && position.z > OFFICE.backZ;
    if (insideDepth && Math.abs(position.x) > OFFICE.halfWidth - 0.65) {
      const sideExit = position.z < OFFICE.sidePassage.minZ + 0.5 && position.z > OFFICE.sidePassage.maxZ - 0.5;
      if (!sideExit) { position.x = previousX; velocity.current.x = 0; }
    }
    if (position.z < OFFICE.backZ + 0.65) { position.z = OFFICE.backZ + 0.65; velocity.current.z = 0; }
    if (previousZ >= OFFICE.frontZ && position.z < OFFICE.frontZ && Math.abs(position.x) > OFFICE.entranceWidth / 2 - 0.55) {
      position.z = OFFICE.frontZ + 0.05; velocity.current.z = Math.max(0, velocity.current.z);
    }
    if (hasInput) {
      targetQuaternion.current.setFromUnitVectors(orientationForward.current.set(0, 0, 1), facing.current.copy(desired.current).normalize());
      group.current.quaternion.slerp(targetQuaternion.current, 1 - Math.exp(-GAME_CONFIG.turnSpeed * dt));
    }
    reportTimer.current += dt;
    if (reportTimer.current > 0.2 && lastPosition.current.distanceToSquared(group.current.position) > 0.002) {
      reportTimer.current = 0;
      lastPosition.current.copy(group.current.position);
      onPosition([group.current.position.x, group.current.position.y, group.current.position.z]);
    }
  });

  void resetToken;
  return <group ref={group} position={INITIAL_POSITION} rotation={[0, INITIAL_YAW, 0]}><CharacterModel speed={speed} shadows={shadows} /></group>;
}));

export default Player;
