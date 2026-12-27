"use client";

import { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import World from "@/components/game/World";
import AgentController from "@/components/game/AgentController";
import AgentNameplate, { type AgentNameplateRegistry } from "@/components/game/AgentNameplate";
import CharacterModel from "@/components/game/CharacterModel";
import { AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, EXECUTIVE_CHAIR_SEAT } from "@/lib/game-config";
import { createAgentRecord, type AgentLifecycleStatus } from "@/lib/agents/agent-registry";
import { DEMO_NAMES, DEMO_ROLES, FLOWER_BRIEF, FLOWER_PREVIEW, FLOWER_STEPS, demoAgentId, demoEventsThrough } from "@/lib/demo/flower-shop";
import styles from "./DemoOffice.module.css";

type Playback = { step: number; elapsed: number; paused: boolean; run: number };
type Action = { type: "send" | "next" | "tick" | "pause" | "replay" };
const INITIAL: Playback = { step: 0, elapsed: 0, paused: false, run: 0 };
function playback(state: Playback, action: Action): Playback {
  if (action.type === "replay") return { ...INITIAL, run: state.run + 1 };
  if (action.type === "pause") return { ...state, paused: !state.paused };
  if (action.type === "send") return state.step === 0 ? { ...state, step: 1, elapsed: 0 } : state;
  if (action.type === "next") return { ...state, step: Math.min(state.step + 1, FLOWER_STEPS.length - 1), elapsed: 0 };
  const duration = FLOWER_STEPS[state.step].duration;
  if (state.paused || !duration) return state;
  return state.elapsed + 250 >= duration ? { ...state, step: state.step + 1, elapsed: 0 } : { ...state, elapsed: state.elapsed + 250 };
}
const noOp = () => {};

function DemoCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const distance = aspect < 1 ? 1.2 : 1;
    camera.position.set(0, 26 * distance, 17 * distance);
    camera.lookAt(0, 0, -14);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return <OrbitControls target={[0, 0, -14]} enablePan={false} minDistance={28} maxDistance={65} minPolarAngle={0.25} maxPolarAngle={1.15} />;
}

function FlowerPreview({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className={styles.previewDialog} onClose={onClose} aria-labelledby="flower-preview-title">
    <header className={styles.previewHeader}><div><p className={styles.eyebrow}>Prepared demo result</p><h2 id="flower-preview-title">Petal &amp; Stem</h2></div><button autoFocus type="button" onClick={() => dialog.current?.close()} className={styles.outlineButton}>Close preview</button></header>
    <iframe title="Prepared flower shop landing page" srcDoc={FLOWER_PREVIEW} sandbox="" className={styles.previewFrame} />
  </dialog>;
}

export default function DemoOffice() {
  const [state, dispatch] = useReducer(playback, INITIAL);
  const [panelOpen, setPanelOpen] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [lifecycles, setLifecycles] = useState<Record<string, AgentLifecycleStatus>>({});
  const [nameplates] = useState<AgentNameplateRegistry>(() => new Map());
  const idleSpeed = useRef(0);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const step = FLOWER_STEPS[state.step];
  const complete = state.step === FLOWER_STEPS.length - 1;
  const events = useMemo(() => demoEventsThrough(state.step, state.run), [state.step, state.run]);
  const roster = useMemo(() => DEMO_ROLES.map((roleId, index) => ({ ...createAgentRecord([], { name: DEMO_NAMES[index], roleId, workstationId: AGENT_WORKSTATIONS[index].id }, demoAgentId(roleId), new Date(0).toISOString()), lifecycleStatus: "Available" as const })), []);
  const agents = useMemo(() => roster.map(agent => ({ ...agent, lifecycleStatus: lifecycles[agent.id] ?? agent.lifecycleStatus })), [roster, lifecycles]);
  const status = useCallback((id: string, value: AgentLifecycleStatus) => setLifecycles(current => current[id] === value ? current : { ...current, [id]: value }), []);
  const progress = Math.round((state.step / (FLOWER_STEPS.length - 1)) * 100);
  const transcript = FLOWER_STEPS.slice(0, state.step + 1);
  const messages = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.paused || !step.duration) return;
    const timer = window.setInterval(() => dispatch({ type: "tick" }), 250);
    return () => window.clearInterval(timer);
  }, [state.paused, step.duration, state.step]);
  useEffect(() => { if (messages.current) messages.current.scrollTop = messages.current.scrollHeight; }, [state.step, panelOpen]);
  const replay = () => { setLifecycles({}); setPreviewOpen(false); dispatch({ type: "replay" }); setPanelOpen(true); };
  const closePreview = () => { setPreviewOpen(false); previewTrigger.current?.focus(); };
  const execution = (id: string) => step.assignments.find(item => demoAgentId(item.role) === id)?.state ?? (id === demoAgentId("project-manager") && state.step > 0 && !complete ? "Running" : "Idle");
  const speakerRole = DEMO_ROLES[DEMO_NAMES.findIndex(name => name === step.speaker)] ?? "project-manager";
  const currentSpeech = events.filter(event => event.agentId === demoAgentId(speakerRole)).slice(-1);

  return <main className={styles.shell}>
    <header className={styles.header}>
      <a className={styles.brand} href="https://github.com/Ebatestil/artificial-office" target="_blank" rel="noopener noreferrer"><span className={styles.brandMark}>AO</span><span>Artificial Office<small>Step inside your AI team</small></span></a>
      <span className={styles.demoBadge}>Interactive demo · simulated AI · no tokens used</span>
      <a className={styles.setupLink} href="https://github.com/Ebatestil/artificial-office#run-locally" target="_blank" rel="noopener noreferrer">Set up your office <span aria-hidden="true">↗</span></a>
    </header>
    <div className={styles.layout}>
      <section className={styles.stage} aria-label="3D demo office">
        <div className={styles.scene}>
          <Canvas frameloop={state.paused ? "never" : "always"} dpr={[0.75, 1]} camera={{ position: [0, 26, 17], fov: 52 }} gl={{ antialias: false }}>
            <World quality="low" overview officeName="Petal & Stem" />
            <DemoCamera />
            <Suspense fallback={null}>
              <group position={EXECUTIVE_CHAIR_SEAT}><CharacterModel speed={idleSpeed} shadows={false} /></group>
              {agents.map((agent, index) => <AgentController key={`${state.run}-${agent.id}`} agent={agent} index={index} spawned={false} executionState={execution(agent.id)} project={null} workflowEvents={events} team={agents} nameplates={nameplates} ownerChatRequest={agent.roleId === "project-manager" && state.step === 1 ? 1 : null} simulation speedMultiplier={1.5} onHandoffAck={noOp} onStatus={status} onDeparted={noOp} />)}
            </Suspense>
          </Canvas>
          <div className="agent-nameplate-layer">{agents.map(agent => <AgentNameplate key={agent.id} agent={agent} events={currentSpeech} executionStatus={execution(agent.id) === "Running" ? "Working (demo)" : execution(agent.id) === "Completed" ? "Done (demo)" : "Ready"} registry={nameplates} />)}</div>
          <div className={styles.sceneCaption}><span className={styles.liveDot} />Petal &amp; Stem office<span className={styles.cameraHint}>Drag to orbit · scroll to zoom</span></div>
          {state.paused && <div className={styles.pausedBadge}>Demo paused</div>}
        </div>
        <div className={styles.storyBar}>
          <div className={styles.storyHeading}><div><p className={styles.eyebrow}>Flower shop walkthrough <span>· {state.step + 1} / {FLOWER_STEPS.length}</span></p><h1 data-demo-step={step.id}>{step.title}</h1></div><button className={styles.outlineButton} type="button" aria-expanded={panelOpen} onClick={() => setPanelOpen(value => !value)}>{panelOpen ? "Hide details" : "Show details"}</button></div>
          <p className={styles.description}>{step.description}</p>
          <div className={styles.progressTrack} role="progressbar" aria-label="Demo progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div style={{ width: `${progress}%` }} /></div>
          <div className={styles.controls}>
            {state.step === 0 ? <button type="button" className={styles.primaryButton} onClick={() => dispatch({ type: "send" })}>Send flower shop brief <span aria-hidden="true">→</span></button> : <>
              <button type="button" className={styles.outlineButton} onClick={() => dispatch({ type: "pause" })} aria-pressed={state.paused}>{state.paused ? "Resume demo" : "Pause demo"}</button>
              {!complete && <button type="button" className={styles.outlineButton} onClick={() => dispatch({ type: "next" })}>Next step <span aria-hidden="true">→</span></button>}
              <button type="button" className={styles.textButton} onClick={replay}>Replay</button>
            </>}
            {state.step >= 6 && <button ref={previewTrigger} type="button" className={styles.primaryButton} onClick={() => setPreviewOpen(true)}>Open flower shop preview <span aria-hidden="true">↗</span></button>}
          </div>
          {state.step === 0 && <p className={styles.preparedBrief}>{FLOWER_BRIEF}</p>}
        </div>
      </section>
      {panelOpen && <aside className={styles.details} aria-label="Demo conversation and worker progress">
        <section className={styles.team} aria-labelledby="demo-team-title"><div className={styles.sectionHeading}><h2 id="demo-team-title">Your team</h2><span>{state.step === 2 ? "Planning together" : complete ? "Work complete" : state.step === 0 ? "Ready for your brief" : "Scenario in progress"}</span></div>
          <div className={styles.teamGrid}>{agents.map(agent => { const assignment = step.assignments.find(item => demoAgentId(item.role) === agent.id); const involved = ["project-manager", "ui-ux-designer", "software-engineer", "tester"].includes(agent.roleId); const working = execution(agent.id) === "Running"; return <div className={styles.worker} key={agent.id}><span className={styles.avatar} style={{ color: AGENT_ROLE_REGISTRY[agent.roleId].signatureColor }}>{agent.name.slice(0, 1)}</span><div><strong>{agent.name}</strong><small>{AGENT_ROLE_REGISTRY[agent.roleId].displayName}</small></div><span className={`${styles.workerStatus} ${working ? styles.working : ""}`}>{assignment?.state === "Completed" ? "Done" : working ? "Working" : state.step === 2 && involved ? "Meeting" : involved ? "Ready" : "Not assigned"}</span>{assignment && <p>{assignment.task}</p>}</div>; })}</div>
        </section>
        <section className={styles.conversation} aria-labelledby="demo-chat-title"><div className={styles.sectionHeading}><h2 id="demo-chat-title">Office conversation</h2><span>Scripted walkthrough</span></div><div ref={messages} className={styles.messages} role="log" aria-live="polite" aria-relevant="additions">
          {transcript.map((item, index) => <div key={item.id}>
            {index === 1 && <article className={`${styles.message} ${styles.ownerMessage}`}><strong>You · Project owner</strong><p>{FLOWER_BRIEF}</p></article>}
            <article className={styles.message}><strong>{item.speaker}<span>{index === 0 ? "Welcome" : item.title}</span></strong><p>{item.message}</p></article>
          </div>)}
        </div></section>
        <footer className={styles.note}>Prepared messages and page preview. No AI calls, account connection, local file access, or Git actions.</footer>
      </aside>}
    </div>
    {previewOpen && <FlowerPreview onClose={closePreview} />}
  </main>;
}
