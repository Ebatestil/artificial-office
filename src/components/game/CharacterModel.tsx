"use client";

import { memo, Suspense, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { GAME_CONFIG } from "@/lib/game-config";

const CHARACTER_MODEL_URL = "/models/characters/office-developer.glb";
const blobGeometry = new THREE.CircleGeometry(0.48, 12);
const blobMaterial = new THREE.MeshBasicMaterial({ color: "#3f5146", transparent: true, opacity: 0.2, depthWrite: false });
const fallbackBody = new THREE.CapsuleGeometry(0.27, 0.65, 2, 6);
const fallbackHead = new THREE.SphereGeometry(0.22, 8, 6);
const fallbackMaterial = new THREE.MeshStandardMaterial({ color: "#345b67", roughness: 0.9 });

useGLTF.preload(CHARACTER_MODEL_URL);

function LoadingShape() {
  return <group>
    <mesh geometry={fallbackBody} material={fallbackMaterial} position={[0, 0.6, 0]} />
    <mesh geometry={fallbackHead} material={fallbackMaterial} position={[0, 1.33, 0]} />
  </group>;
}

function LoadedCharacter({ speed, shadows }: { speed: React.RefObject<number>; shadows: boolean }) {
  const { scene, animations } = useGLTF(CHARACTER_MODEL_URL);
  const { actions } = useAnimations(animations, scene);
  const walkWeight = useRef(0);

  useEffect(() => {
    const idle = actions.Idle;
    const walk = actions.Walk;
    if (!idle || !walk) return;
    idle.reset().setEffectiveWeight(1).play();
    walk.reset().setEffectiveWeight(0).play();
    return () => { idle.stop(); walk.stop(); };
  }, [actions]);

  useEffect(() => {
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = shadows;
        object.receiveShadow = false;
      }
    });
  }, [scene, shadows]);

  useFrame((_, delta) => {
    const idle = actions.Idle;
    const walk = actions.Walk;
    if (!idle || !walk) return;
    const target = THREE.MathUtils.clamp(speed.current / 4.8, 0, 1);
    walkWeight.current = THREE.MathUtils.damp(walkWeight.current, target, 8, delta);
    walk.setEffectiveWeight(walkWeight.current);
    walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed.current / GAME_CONFIG.playerSpeed, 1, 1.5));
    idle.setEffectiveWeight(1 - walkWeight.current);
  });

  return <primitive object={scene} />;
}

function CharacterModel({ speed, shadows = false }: { speed: React.RefObject<number>; shadows?: boolean }) {
  return <group>
    {!shadows && <mesh geometry={blobGeometry} material={blobMaterial} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} />}
    <Suspense fallback={<LoadingShape />}>
      <LoadedCharacter speed={speed} shadows={shadows} />
    </Suspense>
  </group>;
}

export default memo(CharacterModel);
