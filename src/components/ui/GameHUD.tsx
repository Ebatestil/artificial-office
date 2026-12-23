"use client";

import { useState } from "react";
import type { GraphicsQuality } from "@/lib/game-config";
import { AGENT_ANIMATIONS, AGENT_ROLE_IDS, AGENT_ROLE_REGISTRY, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";

type GameHUDProps = {
  position: [number, number, number];
  quality: GraphicsQuality;
  onQualityChange: (quality: GraphicsQuality) => void;
  fpsLimit: number;
  onFpsLimitChange: (fps: number) => void;
  postProcessing: boolean;
  onPostProcessingChange: (enabled: boolean) => void;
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
  stats: { fps: number; frameTime: number; calls: number; triangles: number; heapMB:number|null; geometries:number; textures:number; activeAnimations:number };
  onReset: () => void;
  kioskNearby: boolean;
  chairPrompt: string | null;
  onChairTalk?: () => void;
  workstationPrompt: string | null;
  reportFallback?: string | null;
  onReportFallback?: () => void;
};

export default function GameHUD({ position, quality, onQualityChange, fpsLimit, onFpsLimitChange, postProcessing, onPostProcessingChange, sensitivity, onSensitivityChange, development, agentPreview, onAgentPreviewChange, previewRole, onPreviewRoleChange, previewAnimation, onPreviewAnimationChange, previewAll, onPreviewAllChange, showPerformance, onTogglePerformance, stats, onReset, kioskNearby, chairPrompt, onChairTalk, workstationPrompt, reportFallback, onReportFallback }: GameHUDProps) {
  const [controlsMinimized, setControlsMinimized] = useState(false);
  return <>
    <header className="hud-header">
      <div className="brand-mark">AO</div>
      <div><div className="eyebrow">ARTIFICIAL OFFICE / CAMPUS</div><h1>Fries&apos;s Office</h1></div>
      <span className="version-pill">PROTOTYPE 01</span>
    </header>
    <aside className={`hud-panel${controlsMinimized ? " hud-panel-minimized" : ""}`} aria-label="Game controls">
      <div className="hud-panel-heading">{!controlsMinimized && <div className="panel-label">CONTROLS</div>}<button type="button" className="hud-panel-toggle" onClick={() => setControlsMinimized((current) => !current)} aria-expanded={!controlsMinimized} aria-label={controlsMinimized ? "Expand controls" : "Minimize controls"}>{controlsMinimized ? <><span className="hud-toggle-symbol" aria-hidden="true">☰</span><span>Controls</span><span className="hud-toggle-chevron" aria-hidden="true">⌄</span></> : <><span>Hide</span><span className="hud-toggle-chevron" aria-hidden="true">⌃</span></>}</button></div>
      {!controlsMinimized && <>
      <div className="control-row"><div className="key-cluster"><kbd>W</kbd></div><span>Move forward</span></div>
      <div className="control-row"><div className="key-cluster"><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><span>Move around</span></div>
      <div className="control-row"><div className="key-cluster"><kbd>Shift</kbd></div><span>Hold to run</span></div>
      <div className="control-row"><div className="key-cluster"><kbd>F</kbd></div><span>Sit or stand at your desk</span></div>
      <div className="control-row"><div className="mouse-icon"><i /></div><span>Click to look · Esc releases · wheel zooms</span></div>
      <div className="panel-divider" />
      <div className="panel-label">POSITION</div>
      <div className="coordinates"><span>X <b>{position[0].toFixed(1)}</b></span><span>Z <b>{position[2].toFixed(1)}</b></span></div>
      <div className="quality-control"><label htmlFor="quality">Graphics</label><select id="quality" value={quality} onChange={(event) => onQualityChange(event.target.value as GraphicsQuality)}><option value="performance">Performance</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="auto">Auto</option></select></div>
      <div className="quality-control"><label htmlFor="fps-limit">Frame limit</label><select id="fps-limit" value={fpsLimit} onChange={(event) => onFpsLimitChange(Number(event.target.value))}><option value={30}>30 FPS</option><option value={45}>45 FPS</option><option value={60}>60 FPS</option><option value={0}>Unlimited</option></select></div>
      <label className="quality-control" htmlFor="post-processing"><span>Color effects</span><input id="post-processing" type="checkbox" checked={postProcessing} onChange={(event) => onPostProcessingChange(event.target.checked)} /></label>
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
      </>}
    </aside>
    <div className="hud-footer"><span><i className="status-dot" /> SANDBOX ACTIVE</span><span>WALK A LITTLE</span></div>
    {kioskNearby&&<div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#071522]/90 px-5 py-3 text-sm font-semibold text-cyan-100 shadow-lg"><kbd className="mr-2 border-cyan-300/40 bg-cyan-300/10 text-cyan-100">E</kbd>Interact with Agent Kiosk</div>}
    {!kioskNearby&&(chairPrompt||workstationPrompt)&&<div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#071522]/90 px-5 py-3 text-sm font-semibold text-cyan-100 shadow-lg">{[chairPrompt,workstationPrompt].filter(Boolean).join(" · ")}</div>}
    {onChairTalk&&<button type="button" onClick={onChairTalk} className="absolute bottom-28 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#071522]/95 px-5 py-3 text-sm font-semibold text-cyan-100 shadow-lg">Talk to Project Manager</button>}
    {reportFallback&&onReportFallback&&<button onClick={onReportFallback} className="absolute bottom-28 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#071522]/95 px-5 py-3 text-sm font-semibold text-amber-100 shadow-lg">{reportFallback}</button>}
    {showPerformance && <div className="performance-panel"><strong>PERFORMANCE</strong><span>{stats.fps} FPS | {stats.frameTime.toFixed(1)} ms</span><span>{stats.calls} draw calls | {stats.triangles.toLocaleString()} triangles</span><span>{stats.activeAnimations} moving/working agents</span><span>{stats.heapMB===null?"JS heap unavailable":`JS heap ${stats.heapMB} MB`}</span><span>{stats.geometries} geometries | {stats.textures} textures</span><span>Graphics: {quality}</span></div>}
  </>;
}
