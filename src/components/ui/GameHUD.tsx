"use client";

import type { GraphicsQuality } from "@/lib/game-config";

type GameHUDProps = {
  position: [number, number, number];
  quality: GraphicsQuality;
  onQualityChange: (quality: GraphicsQuality) => void;
  showPerformance: boolean;
  onTogglePerformance: () => void;
  stats: { fps: number; frameTime: number; calls: number; triangles: number };
  onReset: () => void;
};

export default function GameHUD({ position, quality, onQualityChange, showPerformance, onTogglePerformance, stats, onReset }: GameHUDProps) {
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
      <div className="control-row"><div className="mouse-icon"><i /></div><span>Drag to look · scroll to zoom</span></div>
      <div className="panel-divider" />
      <div className="panel-label">POSITION</div>
      <div className="coordinates"><span>X <b>{position[0].toFixed(1)}</b></span><span>Z <b>{position[2].toFixed(1)}</b></span></div>
      <div className="quality-control"><label htmlFor="quality">Graphics</label><select id="quality" value={quality} onChange={(event) => onQualityChange(event.target.value as GraphicsQuality)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
      <button className="performance-toggle" onClick={onTogglePerformance} aria-pressed={showPerformance}>{showPerformance ? "Hide" : "Show"} performance</button>
      <button className="reset-button" onClick={onReset}><span>↺</span> Reset position</button>
    </aside>
    <div className="hud-footer"><span><i className="status-dot" /> SANDBOX ACTIVE</span><span>WALK A LITTLE</span></div>
    {showPerformance && <div className="performance-panel"><strong>PERFORMANCE</strong><span>{stats.fps} FPS · {stats.frameTime.toFixed(1)} ms</span><span>{stats.calls} draw calls · {stats.triangles.toLocaleString()} triangles</span><span>Graphics: {quality}</span></div>}
  </>;
}
