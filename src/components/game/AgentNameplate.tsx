"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent } from "@/lib/agents/execution-types";

export type AgentNameplateElements = {
  root: HTMLDivElement | null;
  status: HTMLDivElement | null;
  x: number;
  y: number;
  width: number;
  height: number;
  placedX: number;
  placedY: number;
  visible: boolean;
};

export type AgentNameplateRegistry = Map<string, AgentNameplateElements>;

type Props = {
  agent: AgentRecord;
  events: ExecutionEvent[];
  executionStatus: string;
  registry: AgentNameplateRegistry;
};

function AgentNameplate({ agent, events, executionStatus, registry }: Props) {
  const entry = useRef<AgentNameplateElements>({ root: null, status: null, x: 0, y: 0, width: 0, height: 0, placedX: 0, placedY: 0, visible: false });
  const setRoot = useCallback((element: HTMLDivElement | null) => {
    entry.current.root = element;
    if (element) registry.set(agent.id, entry.current);
    else if (registry.get(agent.id) === entry.current) registry.delete(agent.id);
  }, [agent.id, registry]);
  const setStatus = useCallback((element: HTMLDivElement | null) => { entry.current.status = element; }, []);
  const role = AGENT_ROLE_REGISTRY[agent.roleId];
  const speechEvent = [...events].reverse().find(event => typeof event.speech === "string" && (event.agentId === agent.id || event.fromAgentId === agent.id || event.toAgentId === agent.id));
  const [expiredSpeechEvent, setExpiredSpeechEvent] = useState<ExecutionEvent | null>(null);
  useEffect(() => {
    if (!speechEvent) return;
    const timer = window.setTimeout(() => setExpiredSpeechEvent(speechEvent), 5200);
    return () => window.clearTimeout(timer);
  }, [speechEvent]);
  const activeSpeechEvent = speechEvent === expiredSpeechEvent ? undefined : speechEvent;
  const speech = activeSpeechEvent && (activeSpeechEvent.agentId === agent.id || activeSpeechEvent.fromAgentId === undefined || activeSpeechEvent.fromAgentId === agent.id) ? activeSpeechEvent.speech : undefined;

  useLayoutEffect(() => {
    const element = entry.current.root;
    if (element) {
      entry.current.width = element.offsetWidth;
      entry.current.height = element.offsetHeight;
    }
  }, [agent.name, executionStatus, role.displayName, speech]);

  return <div ref={setRoot} className="agent-nameplate" aria-label={`${agent.name}, ${role.displayName}`}>
    <div className="flex flex-col items-center gap-1">
      {typeof speech === "string" && <div key={String(activeSpeechEvent?.id ?? "")} className="speech-bubble w-56 max-w-56 whitespace-normal break-words rounded-lg border border-cyan-200/25 bg-[#071321]/95 px-3 py-2 text-[14px] leading-5 text-cyan-50 shadow-lg">{speech}</div>}
      <div className="max-w-36 rounded-md border border-white/15 bg-[#071321]/90 px-2 py-1 text-center shadow-lg">
        <div style={{ color: role.signatureColor }} className="whitespace-nowrap text-[14px] font-semibold">{agent.name}</div>
        <div className="text-[13px] leading-[18px] text-slate-200">{role.displayName}</div>
        <div ref={setStatus} className="text-[13px] leading-[18px] text-slate-300">{agent.lifecycleStatus}{executionStatus !== "Disconnected" ? ` · ${executionStatus}` : ""}</div>
      </div>
    </div>
  </div>;
}

export default memo(AgentNameplate);
