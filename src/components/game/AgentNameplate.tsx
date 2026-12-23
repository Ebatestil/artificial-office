"use client";

import { memo, useCallback, useLayoutEffect, useRef } from "react";
import { AGENT_ROLE_REGISTRY } from "@/lib/agent-roles";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent } from "@/lib/agents/execution-types";

export type AgentNameplateElements = {
  root: HTMLDivElement | null;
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
  const entry = useRef<AgentNameplateElements>({ root: null, x: 0, y: 0, width: 0, height: 0, placedX: 0, placedY: 0, visible: false });
  const setRoot = useCallback((element: HTMLDivElement | null) => {
    entry.current.root = element;
    if (element) registry.set(agent.id, entry.current);
    else if (registry.get(agent.id) === entry.current) registry.delete(agent.id);
  }, [agent.id, registry]);
  const role = AGENT_ROLE_REGISTRY[agent.roleId];
  const speechEvent = [...events].reverse().find(event => typeof event.speech === "string" && (event.agentId === agent.id || event.fromAgentId === agent.id || event.toAgentId === agent.id));
  const speech = speechEvent && (speechEvent.agentId === agent.id || speechEvent.fromAgentId === undefined || speechEvent.fromAgentId === agent.id) ? speechEvent.speech : undefined;

  useLayoutEffect(() => {
    const element = entry.current.root;
    if (element) {
      entry.current.width = element.offsetWidth;
      entry.current.height = element.offsetHeight;
    }
  }, [agent.name, executionStatus, role.displayName, speech]);

  return <div ref={setRoot} className="agent-nameplate" aria-label={`${agent.name}, ${role.displayName}`}>
    <div className="flex flex-col items-center gap-1">
      {typeof speech === "string" && <div key={String(speechEvent?.id ?? "")} className="speech-bubble w-56 max-w-56 whitespace-normal break-words rounded-lg border border-cyan-200/25 bg-[#071321]/95 px-3 py-2 text-[14px] leading-5 text-cyan-50 shadow-lg">{speech}</div>}
      <div className="max-w-36 rounded-md border border-white/15 bg-[#071321]/90 px-2 py-1 text-center shadow-lg">
        <div style={{ color: role.signatureColor }} className="whitespace-nowrap text-[14px] font-semibold">{agent.name}</div>
        <div className="text-[12px] leading-4 text-slate-200">{role.displayName}</div>
        <div className="text-[12px] leading-4 text-slate-300">{agent.lifecycleStatus}{executionStatus !== "Disconnected" ? ` · ${executionStatus}` : ""}</div>
      </div>
    </div>
  </div>;
}

export default memo(AgentNameplate);
