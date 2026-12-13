"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Player from "./Player";
import World from "./World";
import CameraController from "./CameraController";
import GameHUD from "@/components/ui/GameHUD";
import { GRAPHICS_SETTINGS, INITIAL_POSITION, QUALITY_STORAGE_KEY, type GraphicsQuality } from "@/lib/game-config";

function createGameRenderer(parameters: THREE.WebGLRendererParameters) {
  const renderer = new THREE.WebGLRenderer(parameters);
  renderer.info.autoReset = false;
  return renderer;
}

const RendererSettings = memo(function RendererSettings({ enabled, onStats }: { enabled: boolean; onStats: (stats: { fps: number; frameTime: number; calls: number; triangles: number }) => void }) {
  const clock = useRef(0);
  const frames = useRef(0);
  useFrame((state, delta) => {
    if (!enabled) {
      state.gl.info.reset();
      return;
    }
    clock.current += delta;
    frames.current += 1;
    if (clock.current >= 0.5) {
      onStats({
        fps: Math.round(frames.current / clock.current),
        frameTime: (clock.current / frames.current) * 1000,
        calls: state.gl.info.render.calls,
        triangles: state.gl.info.render.triangles,
      });
      clock.current = 0;
      frames.current = 0;
    }
    state.gl.info.reset();
  }, -1);
  return null;
});

export default function Game() {
  const player = useRef<THREE.Group>(null);
  const [position, setPosition] = useState<[number, number, number]>(INITIAL_POSITION);
  const [resetToken, setResetToken] = useState(0);
  const [quality, setQuality] = useState<GraphicsQuality>("low");
  const [showPerformance, setShowPerformance] = useState(false);
  const [stats, setStats] = useState({ fps: 0, frameTime: 0, calls: 0, triangles: 0 });
  const onPosition = useCallback((next: [number, number, number]) => setPosition(next), []);
  const onStats = useCallback((next: typeof stats) => setStats(next), []);
  const reset = useCallback(() => { setPosition(INITIAL_POSITION); setResetToken((value) => value + 1); }, []);
  const rendererSettings = GRAPHICS_SETTINGS[quality];

  useEffect(() => {
    const saved = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved === "low" || saved === "medium" || saved === "high") {
      const frame = requestAnimationFrame(() => setQuality(saved));
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  const changeQuality = useCallback((next: GraphicsQuality) => {
    setQuality(next);
    localStorage.setItem(QUALITY_STORAGE_KEY, next);
  }, []);

  return <main className="game-shell">
    <Canvas shadows={rendererSettings.shadows} dpr={rendererSettings.dpr} camera={{ position: [0, 5, 8], fov: 52 }} gl={createGameRenderer}>
      <RendererSettings enabled={showPerformance} onStats={onStats} />
      <World quality={quality} />
      <Player key={resetToken} ref={player} resetToken={resetToken} onPosition={onPosition} shadows={rendererSettings.shadows} />
      <CameraController target={player} />
    </Canvas>
    <GameHUD position={position} quality={quality} onQualityChange={changeQuality} showPerformance={showPerformance} onTogglePerformance={() => setShowPerformance((value) => !value)} stats={stats} onReset={reset} />
  </main>;
}
