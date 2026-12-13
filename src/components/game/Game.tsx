"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Player from "./Player";
import World from "./World";
import CameraController from "./CameraController";
import AgentPreview from "./AgentPreview";
import AgentController from "./AgentController";
import AgentManagementModal from "@/components/ui/AgentManagementModal";
import AgentTaskModal from "@/components/ui/AgentTaskModal";
import ProjectManagerModal from "@/components/ui/ProjectManagerModal";
import { useKioskInteraction } from "@/hooks/useKioskInteraction";
import { useAgentRegistry } from "@/hooks/useAgentRegistry";
import { useCodexRunner } from "@/hooks/useCodexRunner";
import GameHUD from "@/components/ui/GameHUD";
import { AGENT_WORKSTATIONS, GAME_CONFIG, getWorkstationAnchors, GRAPHICS_SETTINGS, INITIAL_POSITION, MOUSE_SENSITIVITY_STORAGE_KEY, QUALITY_STORAGE_KEY, type GraphicsQuality } from "@/lib/game-config";
import { AGENT_ANIMATIONS, AGENT_ROLE_IDS, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";
import type { ExecutionState } from "@/lib/agents/execution-types";

const DEVELOPMENT = process.env.NODE_ENV !== "production";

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
  const gameInputActive = useRef(false);
  const [position, setPosition] = useState<[number, number, number]>(INITIAL_POSITION);
  const [resetToken, setResetToken] = useState(0);
  const [quality, setQuality] = useState<GraphicsQuality>("low");
  const [sensitivity, setSensitivity] = useState<number>(GAME_CONFIG.mouseSensitivity);
  const [agentPreview, setAgentPreview] = useState(false);
  const [previewRole, setPreviewRole] = useState<AgentRoleId>(AGENT_ROLE_IDS[0]);
  const [previewAnimation, setPreviewAnimation] = useState<AgentAnimation>(AGENT_ANIMATIONS[0]);
  const [previewAll, setPreviewAll] = useState(false);
  const [showPerformance, setShowPerformance] = useState(false);
  const [stats, setStats] = useState({ fps: 0, frameTime: 0, calls: 0, triangles: 0 });
  const [taskAgentId, setTaskAgentId] = useState<string | null>(null);
  const [executionStates, setExecutionStates] = useState<Record<string, ExecutionState>>({});
  const kiosk = useKioskInteraction(position, gameInputActive);
  const { suspend: suspendGame } = kiosk;
  const registry = useAgentRegistry();
  const { agents, create, reassign, remove, setStatus } = registry;
  const [spawnedAgents, setSpawnedAgents] = useState<string[]>([]);
  const onExecutionState = useCallback((id: string, state: ExecutionState) => setExecutionStates((current) => current[id] === state ? current : { ...current, [id]: state }), []);
  const runner = useCodexRunner(onExecutionState);
  const { bindAgent, ownerInteraction } = runner;
  const nearbyAgent = agents.map((agent) => {
    const station = AGENT_WORKSTATIONS.find((item) => item.id === agent.workstationId)!;
    const approach = getWorkstationAnchors(station).approachPoint;
    const dx = position[0] - approach[0], dz = position[2] - approach[2];
    return { agent, distanceSq: dx * dx + dz * dz };
  }).filter((item) => item.agent.lifecycleStatus === "Available" && item.distanceSq <= 2.6 * 2.6).sort((a, b) => a.distanceSq - b.distanceSq)[0]?.agent ?? null;
  const taskAgent = agents.find((agent) => agent.id === taskAgentId) ?? null;
  const taskOwnedByAgent = !!taskAgent && runner.taskAgentId === taskAgent.id;
  const activeProjectTask = runner.project?.tasks.find((item) => item.state === "Running") ?? null;
  const projectActive = !!runner.project && ["Queued", "Running"].includes(runner.project.state);
  const taskBusyForOtherAgent = (!!runner.task && ["Queued", "Running"].includes(runner.task.state) && !taskOwnedByAgent) || projectActive;
  const busyAgentName = projectActive && activeProjectTask ? agents.find((agent) => agent.id === activeProjectTask.agentId)?.name ?? "Project team" : taskBusyForOtherAgent ? runner.task?.agentName ?? "Another agent" : "";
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
  useEffect(() => {
    const saved = Number(localStorage.getItem(MOUSE_SENSITIVITY_STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= 0.0005 && saved <= 0.006) {
      const frame = requestAnimationFrame(() => setSensitivity(saved));
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  const changeQuality = useCallback((next: GraphicsQuality) => {
    setQuality(next);
    localStorage.setItem(QUALITY_STORAGE_KEY, next);
  }, []);
  const changeSensitivity = useCallback((next: number) => {
    const bounded = THREE.MathUtils.clamp(next, 0.0005, 0.006);
    setSensitivity(bounded);
    localStorage.setItem(MOUSE_SENSITIVITY_STORAGE_KEY, String(bounded));
  }, []);
  const createAgent = useCallback((input: Parameters<typeof create>[0]) => {
    const agent = create(input); setSpawnedAgents((current) => [...current, agent.id]); return agent;
  }, [create]);
  const reassignAgent = useCallback((id: string, workstation: Parameters<typeof reassign>[1]) => {
    reassign(id, workstation); setStatus(id, "Relocating");
  }, [reassign, setStatus]);
  const departAgent = useCallback((id: string) => remove(id), [remove]);
  const openTask = useCallback((id: string) => {
    bindAgent(id); suspendGame(true); gameInputActive.current = false;
    window.dispatchEvent(new Event("game-input-clear"));
    if (document.pointerLockElement) document.exitPointerLock();
    if (agents.find((agent) => agent.id === id)?.roleId === "project-manager") void ownerInteraction();
    setTaskAgentId(id);
  }, [agents, bindAgent, ownerInteraction, suspendGame]);
  const closeTask = useCallback(() => {
    setTaskAgentId(null); suspendGame(false); gameInputActive.current = false;
    window.dispatchEvent(new Event("game-input-clear"));
  }, [suspendGame]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && taskAgentId) { event.preventDefault(); closeTask(); return; }
      if (event.code !== "KeyE" || event.repeat || !nearbyAgent || kiosk.isOpen || taskAgentId) return;
      if (event.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName)) return;
      event.preventDefault(); openTask(nearbyAgent.id);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [closeTask, kiosk.isOpen, nearbyAgent, openTask, taskAgentId]);

  return <main className="game-shell">
    <Canvas frameloop={kiosk.isOpen ? "demand" : "always"} shadows={rendererSettings.shadows} dpr={rendererSettings.dpr} camera={{ position: [0, 5, 8], fov: 52 }} gl={createGameRenderer}>
      <RendererSettings enabled={showPerformance} onStats={onStats} />
      <World quality={quality} />
      {agents.map((agent, index) => <AgentController key={agent.id} agent={agent} index={index} spawned={spawnedAgents.includes(agent.id)} executionState={executionStates[agent.id] ?? "Disconnected"} onStatus={setStatus} onDeparted={departAgent} />)}
      <Player key={resetToken} ref={player} resetToken={resetToken} onPosition={onPosition} shadows={rendererSettings.shadows} inputActive={gameInputActive} suspended={kiosk.suspended} />
      <CameraController target={player} inputActive={gameInputActive} suspended={kiosk.suspended} sensitivity={sensitivity} />
      {DEVELOPMENT && agentPreview && !kiosk.isOpen && <AgentPreview role={previewRole} animation={previewAnimation} showAll={previewAll} shadows={rendererSettings.shadows} />}
    </Canvas>
    <GameHUD position={position} quality={quality} onQualityChange={changeQuality} sensitivity={sensitivity} onSensitivityChange={changeSensitivity} development={DEVELOPMENT} agentPreview={agentPreview} onAgentPreviewChange={setAgentPreview} previewRole={previewRole} onPreviewRoleChange={setPreviewRole} previewAnimation={previewAnimation} onPreviewAnimationChange={setPreviewAnimation} previewAll={previewAll} onPreviewAllChange={setPreviewAll} showPerformance={showPerformance} onTogglePerformance={() => setShowPerformance((value) => !value)} stats={stats} onReset={reset} kioskNearby={kiosk.nearby} workstationPrompt={nearbyAgent ? `[E] Interact with ${nearbyAgent.name}` : null} />
    {kiosk.isOpen&&<AgentManagementModal onClose={kiosk.close} registry={registry} executionStates={executionStates} onCreate={createAgent} onReassign={reassignAgent} onRemove={(id)=>setStatus(id,"Leaving")}/>}
    {taskAgent?.roleId==="project-manager"&&<ProjectManagerModal agents={agents} workspace={runner.workspace||"artificial-office"} connected={runner.connected} state={projectActive?"Running":runner.state} project={runner.project} events={runner.projectEvents} error={runner.error} token={runner.token} onToken={runner.setToken} onConnect={runner.connect} onDisconnect={runner.disconnect} onStart={runner.startProject} onCancel={runner.cancelProject} onClose={closeTask}/>}
    {taskAgent&&taskAgent.roleId!=="project-manager"&&<AgentTaskModal agent={taskAgent} workspace={runner.workspace||"artificial-office"} connected={runner.connected} state={taskOwnedByAgent?runner.state:executionStates[taskAgent.id]??(runner.connected?"Idle":"Disconnected")} busy={taskBusyForOtherAgent} busyAgentName={busyAgentName} task={taskOwnedByAgent?runner.task:null} events={taskOwnedByAgent?runner.events:[]} error={taskOwnedByAgent?runner.error:""} token={runner.token} onToken={runner.setToken} onConnect={runner.connect} onDisconnect={runner.disconnect} onRun={runner.run} onCancel={runner.cancel} onClose={closeTask}/>}
  </main>;
}
