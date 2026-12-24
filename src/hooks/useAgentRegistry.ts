"use client";
import { AGENT_ROLE_IDS } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS } from "@/lib/game-config";


import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createAgentRecord, reassignAgentRecord, removeAgentRecord, renameAgentRecord,
  firstAvailableWorkstation, type AgentRecord, type CreateAgentInput,
} from "@/lib/agents/agent-registry";
import { readAgentRegistry, writeAgentRegistry } from "@/lib/agents/agent-storage";

export function useAgentRegistry(officeId = "default") {
  const officeStorage = useMemo(() => ({ getItem: (key:string) => localStorage.getItem(`${key}:${officeId}`), setItem: (key:string,value:string) => localStorage.setItem(`${key}:${officeId}`,value), removeItem: (key:string) => localStorage.removeItem(`${key}:${officeId}`) }), [officeId]);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const agentsRef = useRef(agents);
  const [storageError, setStorageError] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const commit = useCallback((next: AgentRecord[]) => {
    agentsRef.current = next;
    setAgents(next);
    setStorageError(!writeAgentRegistry(next,officeStorage));
  }, [officeStorage]);
  const create = useCallback((input: CreateAgentInput) => {
    const current = agentsRef.current;
    const agent = createAgentRecord(current, input);
    commit([...current, agent]);
    return agent;
  }, [commit]);
  const rename = useCallback((id: string, name: string) => commit(renameAgentRecord(agentsRef.current, id, name)), [commit]);
  const reassign = useCallback((id: string, workstationId: CreateAgentInput["workstationId"]) => commit(reassignAgentRecord(agentsRef.current, id, workstationId)), [commit]);
  const remove = useCallback((id: string) => commit(removeAgentRecord(agentsRef.current, id)), [commit]);
  const setStatus = useCallback((id: string, status: AgentRecord["lifecycleStatus"]) => {
    const current = agentsRef.current.find((agent) => agent.id === id);
    if (!current || current.lifecycleStatus === status) return;
    commit(agentsRef.current.map((agent) => agent.id === id ? { ...agent, lifecycleStatus: status } : agent));
  }, [commit]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let previous = readAgentRegistry(officeStorage);
      try { if (!previous.length && !localStorage.getItem("artificial-office-legacy-roster-migrated")) { previous=readAgentRegistry(); localStorage.setItem("artificial-office-legacy-roster-migrated",officeId); } } catch {}
      const defaults = ["Rudeus","Overlord","Jarvis","Friday","Edith","Lord Grim"];
      const stored = AGENT_ROLE_IDS.map((roleId,index) => {
        const saved = previous.find(agent=>agent.roleId===roleId);
        const agent=createAgentRecord([], {name:saved?.name??defaults[index],roleId,workstationId:AGENT_WORKSTATIONS[index].id},saved?.id);
        return {...agent,lifecycleStatus:"Available" as const};
      });
      writeAgentRegistry(stored,officeStorage);
      agentsRef.current = stored;
      setAgents(stored);
      setStorageReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [officeStorage,officeId]);
  useEffect(() => {
    if (!storageReady) return;
    // React Strict Mode may replay mount effects. Read the latest committed
    // roster so a replay cannot select the workstation just occupied by the
    // first pass.
    const current = agentsRef.current;
    if (current.some((agent) => agent.roleId === "project-manager")) return;
    const workstationId = firstAvailableWorkstation(current);
    if (workstationId) create({ name: "Rudeus", roleId: "project-manager", workstationId });
  }, [agents, create, storageReady]);
  return { agents, create, rename, reassign, remove, setStatus, storageError };
}
