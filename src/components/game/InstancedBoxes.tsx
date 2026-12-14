"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";

export type BoxTransform = readonly [x: number, y: number, z: number, width: number, height: number, depth: number, rotationY?: number];

const unitBox = new THREE.BoxGeometry(1, 1, 1);

export default function InstancedBoxes({ boxes, material, geometry = unitBox, shadows = false }: { boxes: readonly BoxTransform[]; material: THREE.Material; geometry?: THREE.BufferGeometry; shadows?: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const transform = new THREE.Object3D();
    boxes.forEach(([x, y, z, width, height, depth, rotationY = 0], index) => {
      transform.position.set(x, y, z);
      transform.rotation.set(0, rotationY, 0);
      transform.scale.set(width, height, depth);
      transform.updateMatrix();
      mesh.current?.setMatrixAt(index, transform.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [boxes]);
  return <instancedMesh ref={mesh} args={[geometry, material, boxes.length]} castShadow={shadows} receiveShadow={shadows} />;
}
