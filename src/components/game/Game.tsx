"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import Player from "./Player";
import World from "./World";
import CameraController from "./CameraController";
import AgentPreview from "./AgentPreview";
import AgentController from "./AgentController";
import AgentNameplate, { type AgentNameplateRegistry } from "./AgentNameplate";
import AgentManagementModal from "@/components/ui/AgentManagementModal";
import AgentTaskModal from "@/components/ui/AgentTaskModal";
import ProjectManagerChat from "@/components/ui/ProjectManagerChat";
import { useKioskInteraction } from "@/hooks/useKioskInteraction";
import { useAgentRegistry } from "@/hooks/useAgentRegistry";
import { useCodexRunner } from "@/hooks/useCodexRunner";
import GameHUD from "@/components/ui/GameHUD";
import { AGENT_WORKSTATIONS, EXECUTIVE_CHAIR_APPROACH, EXECUTIVE_STANDING_POINT, FPS_LIMIT_STORAGE_KEY, GAME_CONFIG, getWorkstationAnchors, GRAPHICS_SETTINGS, INITIAL_POSITION, MOUSE_SENSITIVITY_STORAGE_KEY, POST_PROCESSING_STORAGE_KEY, QUALITY_STORAGE_KEY, type GraphicsQuality } from "@/lib/game-config";
import { AGENT_ANIMATIONS, AGENT_ROLE_IDS, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";
import type { ExecutionState, ProjectRecord } from "@/lib/agents/execution-types";

const DEVELOPMENT = process.env.NODE_ENV !== "production";
const ACTIVE_PROJECT_STATES = ["Queued", "Planning", "Running", "Handoff", "Paused", "ReportingIncident", "AwaitingOwnerDecision", "Resuming", "Blocked"];
const SIMULATION_PROJECT:ProjectRecord = {id:"animation-playground",objective:"Isolated animation simulation",assignedAgentIds:[],currentStage:"simulation",state:"Running",tasks:[],deliverables:[],incidents:[],currentIncidentId:null,events:0,finalReport:"",ownerInteractionRequired:false,createdAt:new Date(0).toISOString(),completedAt:null};

function createGameRenderer(parameters: THREE.WebGLRendererParameters) {
  const renderer = new THREE.WebGLRenderer(parameters);
  renderer.info.autoReset = false;
  return renderer;
}

type PerformanceStats={fps:number;frameTime:number;calls:number;triangles:number;heapMB:number|null;geometries:number;textures:number;activeAnimations:number};
const RendererSettings = memo(function RendererSettings({ enabled, onStats }: { enabled: boolean; onStats: (stats: Omit<PerformanceStats,"activeAnimations">) => void }) {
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
      const heap=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize;
      onStats({
        fps: Math.round(frames.current / clock.current),
        frameTime: (clock.current / frames.current) * 1000,
        calls: state.gl.info.render.calls,
        triangles: state.gl.info.render.triangles,
        heapMB:heap===undefined?null:Math.round(heap/1024/1024),
        geometries:state.gl.info.memory.geometries,
        textures:state.gl.info.memory.textures,
      });
      clock.current = 0;
      frames.current = 0;
    }
    state.gl.info.reset();
  }, -1);
  return null;
});

const FrameLimiter = memo(function FrameLimiter({ fps, enabled }: { fps: number; enabled: boolean }) {
  const { advance } = useThree();
  useEffect(() => {
    if (!enabled || fps <= 0) return;
    const interval = 1000 / fps;
    let nextFrame = 0;
    let request = 0;
    const tick = (timestamp: number) => {
      if (nextFrame === 0 || timestamp + 0.25 >= nextFrame) {
        advance(timestamp);
        nextFrame = nextFrame === 0 ? timestamp + interval : nextFrame + interval;
        if (nextFrame < timestamp - interval) nextFrame = timestamp + interval;
      }
      request = window.requestAnimationFrame(tick);
    };
    request = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(request);
  }, [advance, enabled, fps]);
  return null;
});

export default function Game({officeId = "default", officeName = "Admin Office", onOpenHub}: {officeId?: string; officeName?: string; onOpenHub?:()=>void}) {
  const player = useRef<THREE.Group>(null);
  const [nameplates] = useState<AgentNameplateRegistry>(() => new Map());
  const gameInputActive = useRef(false);
  const openProjectHub = useCallback(() => {
    gameInputActive.current=false;
    if(document.pointerLockElement)document.exitPointerLock();
    window.dispatchEvent(new Event("game-input-clear"));
    onOpenHub?.();
  },[onOpenHub]);
  const [position, setPosition] = useState<[number, number, number]>(INITIAL_POSITION);
  const [seated, setSeated] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const [quality, setQuality] = useState<GraphicsQuality>("low");
  const [fpsLimit, setFpsLimit] = useState(() => {
    if (typeof window === "undefined") return GRAPHICS_SETTINGS.low.fpsLimit;
    const saved = Number(localStorage.getItem(FPS_LIMIT_STORAGE_KEY));
    return [30, 45, 60, 0].includes(saved) ? saved : GRAPHICS_SETTINGS.low.fpsLimit;
  });
  const [postProcessing, setPostProcessing] = useState(() => typeof window !== "undefined" && localStorage.getItem(POST_PROCESSING_STORAGE_KEY) === "true");
  const [autoDpr,setAutoDpr]=useState(0.9);
  const [sensitivity, setSensitivity] = useState<number>(GAME_CONFIG.mouseSensitivity);
  const [agentPreview, setAgentPreview] = useState(false);
  const [previewRole, setPreviewRole] = useState<AgentRoleId>(AGENT_ROLE_IDS[0]);
  const [previewAnimation, setPreviewAnimation] = useState<AgentAnimation>(AGENT_ANIMATIONS[0]);
  const [previewAll, setPreviewAll] = useState(false);
  const [showPerformance, setShowPerformance] = useState(false);
  const [pageVisible,setPageVisible]=useState(true);
  const [playgroundOpen,setPlaygroundOpen]=useState(false);
  const [simulationEvents,setSimulationEvents]=useState<import("@/lib/agents/execution-types").ExecutionEvent[]>([]);
  const [simulationPreview,setSimulationPreview]=useState<{role:AgentRoleId|null;animation:AgentAnimation|null;speed:number}>({role:null,animation:null,speed:1});
  const [stats, setStats] = useState<PerformanceStats>({ fps: 0, frameTime: 0, calls: 0, triangles: 0, heapMB: null, geometries: 0, textures: 0, activeAnimations: 0 });
  const [taskAgentId, setTaskAgentId] = useState<string | null>(null);
  const [ownerChatRequest, setOwnerChatRequest] = useState<number | null>(null);
  const [teamPanelOpen, setTeamPanelOpen] = useState(true);
  const [ownerChatError, setOwnerChatError] = useState(false);
  const ownerChatSequence = useRef(0);
  const [executionStates, setExecutionStates] = useState<Record<string, ExecutionState>>({});
  const kiosk = useKioskInteraction(position, gameInputActive);
  const { suspend: suspendGame } = kiosk;
  const registry = useAgentRegistry(officeId);
  const { agents, create, reassign, remove, setStatus } = registry;
  const [spawnedAgents, setSpawnedAgents] = useState<string[]>([]);
  const onExecutionState = useCallback((id: string, state: ExecutionState) => setExecutionStates((current) => current[id] === state ? current : { ...current, [id]: state }), []);
  const runner = useCodexRunner(onExecutionState);
  const { bindAgent, ownerInteraction, acknowledgeHandoff } = runner;
  const ownerReportReady = !!runner.project?.ownerInteractionRequired && ["Completed", "AwaitingOwnerDecision"].includes(runner.project.state);
  const managerAgent = agents.find((agent) => agent.roleId === "project-manager");
  const latestChatReply = runner.chat.messages.at(-1);
  const managerSpeech = managerAgent && (runner.chat.state === "Running" || latestChatReply?.role === "assistant") ? [{ id: `pm-chat-${runner.chat.messages.length}-${runner.chat.state}`, type: "OwnerInteraction", agentId: managerAgent.id, speech: runner.chat.state === "Running" ? "I'm working on that now." : latestChatReply?.text.slice(0, 100) }] : [];
  const chairNearby = !seated && Math.hypot(position[0] - EXECUTIVE_CHAIR_APPROACH[0], position[2] - EXECUTIVE_CHAIR_APPROACH[2]) < 2.5;
  const managerNavigationBlocked = managerAgent?.lifecycleStatus === "Blocked";
  const nearbyAgent = agents.map((agent) => {
    const station = AGENT_WORKSTATIONS.find((item) => item.id === agent.workstationId)!;
    const approach = agent.roleId === "project-manager" && ownerReportReady ? EXECUTIVE_STANDING_POINT : getWorkstationAnchors(station).approachPoint;
    const dx = position[0] - approach[0], dz = position[2] - approach[2];
    return { agent, distanceSq: dx * dx + dz * dz };
  }).filter((item) => item.agent.lifecycleStatus === "Available" && item.distanceSq <= 2.6 * 2.6).sort((a, b) => a.distanceSq - b.distanceSq)[0]?.agent ?? null;
  const taskAgent = agents.find((agent) => agent.id === taskAgentId) ?? null;
  const taskOwnedByAgent = !!taskAgent && runner.taskAgentId === taskAgent.id;
  const activeProjectTask = runner.project?.tasks.find((item) => item.state === "Running") ?? null;
  const projectActive = !!runner.project && ACTIVE_PROJECT_STATES.includes(runner.project.state);
  const currentIncident = runner.project?.incidents.find((incident) => incident.id === runner.project?.currentIncidentId) ?? null;
  const busyAgentName = projectActive && activeProjectTask ? agents.find((agent) => agent.id === activeProjectTask.agentId)?.name ?? "Project team" : currentIncident ? agents.find((agent) => agent.id === currentIncident.agentId)?.name ?? "Project Manager team" : runner.task?.agentName ?? "Another agent";
  const taskBusyForOtherAgent = (!!runner.task && ["Queued", "Running"].includes(runner.task.state) && !taskOwnedByAgent) || projectActive;
  const onPosition = useCallback((next: [number, number, number]) => setPosition(next), []);
  const closeSimulation = useCallback(() => { setSimulationEvents([]); setSimulationPreview({role:null,animation:null,speed:1}); setPlaygroundOpen(false); }, []);
  const runAgentTask = useCallback((...args: Parameters<typeof runner.run>) => { closeSimulation(); return runner.run(...args); }, [closeSimulation, runner.run]);
  const sendManagerChat = useCallback((message: string, model: string) => { closeSimulation(); return runner.sendChat(message, model, agents); }, [closeSimulation, runner.sendChat, agents]);
  const onStats = useCallback((next: Omit<PerformanceStats,"activeAnimations">) => { if(showPerformance)setStats({...next,activeAnimations:agents.filter(agent=>["Arriving","Navigating","Relocating"].includes(agent.lifecycleStatus)||executionStates[agent.id]==="Running").length}); if(quality==="auto")setAutoDpr(current=>next.fps<32?Math.max(.55,current-.1):next.fps>56?Math.min(1.1,current+.05):current); }, [agents,executionStates,quality,showPerformance]);
  const reset = useCallback(() => { setSeated(false); setPosition(INITIAL_POSITION); setResetToken((value) => value + 1); }, []);
  const rendererSettings = GRAPHICS_SETTINGS[quality];

  useEffect(() => {
    const saved = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved === "performance" || saved === "low" || saved === "medium" || saved === "high" || saved === "auto") {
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
  useEffect(() => {
    const updateVisibility=()=>setPageVisible(document.visibilityState==="visible");
    updateVisibility();
    document.addEventListener("visibilitychange",updateVisibility);
    return ()=>document.removeEventListener("visibilitychange",updateVisibility);
  }, []);
  const changeQuality = useCallback((next: GraphicsQuality) => {
    setQuality(next);
    localStorage.setItem(QUALITY_STORAGE_KEY, next);
  }, []);
  const changeFpsLimit = useCallback((next: number) => {
    setFpsLimit(next);
    localStorage.setItem(FPS_LIMIT_STORAGE_KEY, String(next));
  }, []);
  const changePostProcessing = useCallback((next: boolean) => {
    setPostProcessing(next);
    localStorage.setItem(POST_PROCESSING_STORAGE_KEY, String(next));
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
  const summonManager = useCallback(() => {
    if (ownerChatRequest !== null || taskAgentId) return;
    setOwnerChatError(false);
    setOwnerChatRequest(++ownerChatSequence.current);
  }, [ownerChatRequest, taskAgentId]);
  const previousChatState = useRef(runner.chat.state);
  useEffect(() => {
    const previous = previousChatState.current;
    previousChatState.current = runner.chat.state;
    if (previous === "Running" && runner.chat.state === "Idle" && seated && !taskAgentId && managerAgent) summonManager();
  }, [runner.chat.state, seated, taskAgentId, managerAgent, summonManager]);
  const onOwnerChatArrival = useCallback((id: string, request: number, arrived: boolean) => {
    if (request !== ownerChatSequence.current) return;
    if (arrived) openTask(id);
    else { setOwnerChatError(true); setOwnerChatRequest(null); }
  }, [openTask]);
  const closeTask = useCallback(() => {
    setOwnerChatRequest(null);
    setTaskAgentId(null); suspendGame(false); gameInputActive.current = false;
    window.dispatchEvent(new Event("game-input-clear"));
  }, [suspendGame]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && taskAgentId) { event.preventDefault(); closeTask(); return; }
      if (event.target instanceof HTMLElement && (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable)) return;
      if (event.code === "KeyF" && !event.repeat && !kiosk.isOpen && !taskAgentId && (seated || chairNearby)) {
        event.preventDefault(); setSeated((current) => !current); return;
      }
      if(event.code === "KeyE" && !event.repeat && !taskAgentId && !seated && Math.hypot(position[0]-7,position[2]-7)<3){event.preventDefault();openProjectHub();return;}
      if (event.code !== "KeyE" || event.repeat || kiosk.isOpen || taskAgentId) return;
      if (seated && managerAgent) { event.preventDefault(); summonManager(); return; }
      if (nearbyAgent) { event.preventDefault(); openTask(nearbyAgent.id); }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [chairNearby, closeTask, kiosk.isOpen, managerAgent, nearbyAgent, openTask, seated, summonManager, taskAgentId, position, openProjectHub]);

  return <main className="game-shell">
    <Canvas className={postProcessing ? "post-processed" : undefined} frameloop={kiosk.isOpen||!pageVisible ? "demand" : fpsLimit>0 ? "never" : "always"} shadows={rendererSettings.shadows ? "percentage" : false} dpr={quality==="auto"?autoDpr:rendererSettings.dpr} camera={{ position: [0, 5, 8], fov: 52 }} gl={createGameRenderer}>
      <FrameLimiter fps={fpsLimit} enabled={!kiosk.isOpen&&pageVisible&&fpsLimit>0} />
      <RendererSettings enabled={showPerformance||quality==="auto"} onStats={onStats} />
      <World quality={quality} overview={seated} officeName={officeName} onOpenHub={openProjectHub} />
      {agents.map((agent, index) => <AgentController key={agent.id} agent={agent} index={index} spawned={spawnedAgents.includes(agent.id)} executionState={runner.chat.workers?.[agent.id] ?? executionStates[agent.id] ?? "Disconnected"} project={playgroundOpen ? SIMULATION_PROJECT : runner.project} workflowEvents={playgroundOpen ? simulationEvents : [...runner.projectEvents, ...(runner.chat.workerEvents ?? [])]} team={agents} nameplates={nameplates} ownerChatRequest={agent.roleId==="project-manager"?ownerChatRequest:null} onOwnerChatArrival={onOwnerChatArrival} simulation={playgroundOpen} animationOverride={playgroundOpen && simulationPreview.role===agent.roleId ? simulationPreview.animation : null} speedMultiplier={simulationPreview.speed} onHandoffAck={playgroundOpen?()=>{}:acknowledgeHandoff} onStatus={playgroundOpen?()=>{}:setStatus} onDeparted={playgroundOpen?()=>{}:departAgent} />)}
      <Player key={resetToken} ref={player} resetToken={resetToken} onPosition={onPosition} shadows={rendererSettings.shadows} seated={seated} inputActive={gameInputActive} suspended={kiosk.suspended} />
      <CameraController target={player} inputActive={gameInputActive} suspended={kiosk.suspended} seated={seated} sensitivity={sensitivity} />
      {DEVELOPMENT && agentPreview && !kiosk.isOpen && <AgentPreview role={previewRole} animation={previewAnimation} showAll={previewAll} shadows={rendererSettings.shadows} />}
    </Canvas>
    <div className="agent-nameplate-layer" style={{ display: kiosk.isOpen ? "none" : "block" }}>
      {agents.map(agent => <AgentNameplate key={agent.id} agent={agent} events={playgroundOpen ? simulationEvents : [...runner.projectEvents, ...(runner.chat.workerEvents ?? []), ...managerSpeech]} executionStatus={agent.roleId==="project-manager"&&runner.chat.state==="Running"?"Working":runner.chat.workers?.[agent.id]??executionStates[agent.id] ?? "Disconnected"} registry={nameplates} />)}
    </div>
    <GameHUD position={position} quality={quality} onQualityChange={changeQuality} fpsLimit={fpsLimit} onFpsLimitChange={changeFpsLimit} postProcessing={postProcessing} onPostProcessingChange={changePostProcessing} sensitivity={sensitivity} onSensitivityChange={changeSensitivity} development={DEVELOPMENT} agentPreview={agentPreview} onAgentPreviewChange={setAgentPreview} previewRole={previewRole} onPreviewRoleChange={setPreviewRole} previewAnimation={previewAnimation} onPreviewAnimationChange={setPreviewAnimation} onPreviewAllChange={setPreviewAll} previewAll={previewAll} showPerformance={showPerformance} onTogglePerformance={() => setShowPerformance((value) => !value)} stats={stats} onReset={reset} kioskNearby={kiosk.nearby} chairPrompt={seated ? managerAgent ? ownerChatRequest!==null ? "Project Manager is coming to your deskâ€¦" : ownerChatError ? "Project Manager could not reach your desk Â· [E] Retry" : "[F] Stand up Â· [E] Talk to Project Manager" : "[F] Stand up" : chairNearby ? "[F] Sit at your desk" : null} onChairTalk={seated&&managerAgent&&ownerChatRequest===null?summonManager:undefined} workstationPrompt={nearbyAgent ? nearbyAgent.roleId === "project-manager" && ownerReportReady ? "[E] Review Project Manager report" : `[E] Interact with ${nearbyAgent.name}` : null} reportFallback={ownerReportReady&&managerNavigationBlocked&&!taskAgentId&&!kiosk.isOpen?runner.project?.state==="Completed"?"Open Project Manager report":"Open incident decision terminal":null} onReportFallback={managerAgent?()=>openTask(managerAgent.id):undefined} />
    {!seated&&Math.hypot(position[0]-7,position[2]-7)<3&&<div className="pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-[#081321]/95 px-4 py-3 text-sm text-cyan-100">[E] Enter project warp</div>}
    <button type="button" onClick={openProjectHub} className="fixed bottom-5 left-5 z-40 rounded-xl border border-cyan-200/30 bg-[#081321]/95 px-4 py-3 text-sm text-cyan-100">Project hub · {officeName}</button>
    <aside aria-label="Team activity" className="fixed left-5 top-24 z-40 max-h-[60dvh] w-72 overflow-y-auto rounded-xl border border-cyan-200/20 bg-[#081321]/95 p-3 text-slate-100 shadow-xl">
      <button type="button" aria-expanded={teamPanelOpen} onClick={()=>setTeamPanelOpen(value=>!value)} className="flex w-full items-center justify-between text-sm font-semibold"><span>Team activity</span><span>{teamPanelOpen ? "Hide" : "Show"}</span></button>
      {teamPanelOpen&&<div className="mt-3 space-y-3" aria-live="polite">
        <p className="text-xs text-cyan-100">{runner.chat.state === "Running" ? "Rudeus is coordinating the request" : "Waiting for your next request"}</p>
        {agents.filter(agent=>agent.roleId!=="project-manager").map(agent=>{const state=runner.chat.workers?.[agent.id];const detail=runner.chat.workerDetails?.[agent.id];return <div key={agent.id} className="border-t border-white/10 pt-2"><div className="flex justify-between gap-2 text-sm"><strong>{agent.name}</strong><span className={state === "Running" ? "text-cyan-200" : state === "Completed" ? "text-emerald-200" : state === "Failed" ? "text-rose-200" : "text-slate-400"}>{state === "Running" ? "Working" : state ?? "Available"}</span></div><p className="mt-1 text-xs text-slate-400">{agent.roleId.replaceAll("-"," ")}</p>{detail&&<p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-slate-200">{detail.task}</p>}</div>;})}
      </div>}
    </aside>
    {kiosk.isOpen&&<AgentManagementModal officeName={officeName} onClose={kiosk.close} registry={registry} executionStates={{...executionStates,...runner.chat.workers}} onCreate={createAgent} onReassign={reassignAgent} onRemove={(id)=>setStatus(id,"Leaving")}/>}
    {taskAgent?.roleId==="project-manager"&&<ProjectManagerChat agents={agents} models={runner.models} chat={runner.chat} connected={runner.connected} error={runner.error} onSend={async (message, model) => { const sent = await sendManagerChat(message, model); if (sent) closeTask(); return sent; }} onCancel={runner.cancelChat} onClose={closeTask}/>}
    {taskAgent&&taskAgent.roleId!=="project-manager"&&<AgentTaskModal agent={taskAgent} workspace={runner.workspace||"artificial-office"} connected={runner.connected} state={taskOwnedByAgent?runner.state:executionStates[taskAgent.id]??(runner.connected?"Idle":"Disconnected")} busy={taskBusyForOtherAgent} busyAgentName={busyAgentName} task={taskOwnedByAgent?runner.task:null} events={taskOwnedByAgent?runner.events:[]} error={taskOwnedByAgent?runner.error:""} token={runner.token} onToken={runner.setToken} onConnect={runner.connect} onDisconnect={runner.disconnect} onRun={runAgentTask} onCancel={runner.cancel} onClose={closeTask}/>}
  </main>;
}
