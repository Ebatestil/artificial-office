"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAgentRecord, reassignAgentRecord, removeAgentRecord, renameAgentRecord,
  firstAvailableWorkstation, type AgentRecord, type CreateAgentInput,
} from "@/lib/agents/agent-registry";
import { readAgentRegistry, writeAgentRegistry } from "@/lib/agents/agent-storage";

export function useAgentRegistry() {
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const agentsRef = useRef(agents);
  const [storageError, setStorageError] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const commit = useCallback((next: AgentRecord[]) => {
    agentsRef.current = next;
    setAgents(next);
    setStorageError(!writeAgentRegistry(next));
  }, []);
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
      const stored = readAgentRegistry();
      agentsRef.current = stored;
      setAgents(stored);
      setStorageReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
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
