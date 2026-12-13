"use client";

import type { GraphicsQuality } from "@/lib/game-config";
import { AGENT_ANIMATIONS, AGENT_ROLE_IDS, AGENT_ROLE_REGISTRY, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";

type GameHUDProps = {
  position: [number, number, number];
  quality: GraphicsQuality;
  onQualityChange: (quality: GraphicsQuality) => void;
  sensitivity: number;
  onSensitivityChange: (sensitivity: number) => void;
  development: boolean;
  agentPreview: boolean;
  onAgentPreviewChange: (enabled: boolean) => void;
  previewRole: AgentRoleId;
  onPreviewRoleChange: (role: AgentRoleId) => void;
  previewAnimation: AgentAnimation;
  onPreviewAnimationChange: (animation: AgentAnimation) => void;
  previewAll: boolean;
  onPreviewAllChange: (enabled: boolean) => void;
  showPerformance: boolean;
  onTogglePerformance: () => void;
  stats: { fps: number; frameTime: number; calls: number; triangles: number };
  onReset: () => void;
  kioskNearby: boolean;
  workstationPrompt: string | null;
};

export default function GameHUD({ position, quality, onQualityChange, sensitivity, onSensitivityChange, development, agentPreview, onAgentPreviewChange, previewRole, onPreviewRoleChange, previewAnimation, onPreviewAnimationChange, previewAll, onPreviewAllChange, showPerformance, onTogglePerformance, stats, onReset, kioskNearby, workstationPrompt }: GameHUDProps) {
  return <>
    <header className="hud-header">
      <div className="brand-mark">AO</div>
      <div><div className="eyebrow">ARTIFICIAL OFFICE / CAMPUS</div><h1>Fries&apos;s Office</h1></div>
      <span className="version-pill">PROTOTYPE 01</span>
    </header>
    <aside className="hud-panel">
      <div className="panel-label">CONTROLS</div>
      <div className="control-row"><div className="key-cluster"><kbd>W</kbd></div><span>Move forward</span></div>
      <div className="control-row"><div className="key-cluster"><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><span>Move around</span></div>
      <div className="control-row"><div className="key-cluster"><kbd>Shift</kbd></div><span>Hold to run</span></div>
      <div className="control-row"><div className="mouse-icon"><i /></div><span>Click to look · Esc releases · wheel zooms</span></div>
      <div className="panel-divider" />
      <div className="panel-label">POSITION</div>
      <div className="coordinates"><span>X <b>{position[0].toFixed(1)}</b></span><span>Z <b>{position[2].toFixed(1)}</b></span></div>
      <div className="quality-control"><label htmlFor="quality">Graphics</label><select id="quality" value={quality} onChange={(event) => onQualityChange(event.target.value as GraphicsQuality)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
      <div className="quality-control"><label htmlFor="sensitivity">Sensitivity</label><input id="sensitivity" style={{ width: 96 }} type="range" min="0.0005" max="0.006" step="0.0005" value={sensitivity} onChange={(event) => onSensitivityChange(Number(event.target.value))} /></div>
      <button className="performance-toggle" onClick={onTogglePerformance} aria-pressed={showPerformance}>{showPerformance ? "Hide" : "Show"} performance</button>
      {development && <button className="performance-toggle" onClick={() => onAgentPreviewChange(!agentPreview)} aria-pressed={agentPreview}>{agentPreview ? "Hide" : "Preview"} agents</button>}
      {development && agentPreview && <div className="agent-preview-controls">
        <div className="quality-control"><label htmlFor="agent-role">Role</label><select id="agent-role" value={previewRole} onChange={(event) => onPreviewRoleChange(event.target.value as AgentRoleId)}>{AGENT_ROLE_IDS.map((id) => <option key={id} value={id}>{AGENT_ROLE_REGISTRY[id].displayName}</option>)}</select></div>
        <div className="quality-control"><label htmlFor="agent-animation">Animation</label><select id="agent-animation" value={previewAnimation} onChange={(event) => onPreviewAnimationChange(event.target.value as AgentAnimation)}>{AGENT_ANIMATIONS.map((animation) => <option key={animation} value={animation}>{animation}</option>)}</select></div>
        <div style={{ color: AGENT_ROLE_REGISTRY[previewRole].signatureColor, fontSize: 9, lineHeight: 1.3, margin: "2px 0 8px" }}>{AGENT_ROLE_REGISTRY[previewRole].description}</div>
        <button className="performance-toggle" onClick={() => onPreviewAllChange(!previewAll)} aria-pressed={previewAll}>{previewAll ? "Show selected agent" : "Show all six"}</button>
      </div>}
      <button className="reset-button" onClick={onReset}><span>↺</span> Reset position</button>
    </aside>
    <div className="hud-footer"><span><i className="status-dot" /> SANDBOX ACTIVE</span><span>WALK A LITTLE</span></div>
    {kioskNearby&&<div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#071522]/90 px-5 py-3 text-sm font-semibold text-cyan-100 shadow-lg"><kbd className="mr-2 border-cyan-300/40 bg-cyan-300/10 text-cyan-100">E</kbd>Interact with Agent Kiosk</div>}
    {!kioskNearby&&workstationPrompt&&<div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#071522]/90 px-5 py-3 text-sm font-semibold text-cyan-100 shadow-lg">{workstationPrompt}</div>}
    {showPerformance && <div className="performance-panel"><strong>PERFORMANCE</strong><span>{stats.fps} FPS · {stats.frameTime.toFixed(1)} ms</span><span>{stats.calls} draw calls · {stats.triangles.toLocaleString()} triangles</span><span>Graphics: {quality}</span></div>}
  </>;
}
