import { AGENT_ROLE_REGISTRY, AGENT_ROLE_IDS } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS } from "@/lib/game-config";
import type { AgentRecord } from "./agent-registry";

export const AGENT_STORAGE_KEY = "artificial-office-agents:v1";
export const AGENT_STORAGE_VERSION = 1;

export type AgentStorageAdapter = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const browserStorage = (): AgentStorageAdapter | undefined => {
  if (typeof window === "undefined") return undefined;
  try { return window.localStorage; } catch { return undefined; }
};
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function validRecord(value: unknown): value is AgentRecord {
  if (!isObject(value)) return false;
  const roleId = value.roleId;
  const stationId = value.workstationId;
  if (typeof roleId !== "string" || !AGENT_ROLE_IDS.includes(roleId as (typeof AGENT_ROLE_IDS)[number])) return false;
  if (typeof stationId !== "string" || !AGENT_WORKSTATIONS.some((station) => station.id === stationId)) return false;
  return typeof value.id === "string" && value.id.length > 0 && value.id.length <= 100
    && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 40
    && value.modelPath === AGENT_ROLE_REGISTRY[roleId as (typeof AGENT_ROLE_IDS)[number]].modelPath
    && typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt))
    && ["Arriving", "Navigating", "Available", "Relocating", "Blocked", "Leaving"].includes(String(value.lifecycleStatus)) && value.executionStatus === "disconnected";
}

export function readAgentRegistry(storage = browserStorage()): AgentRecord[] {
  if (!storage) return [];
  let parsed: unknown;
  try {
    const raw = storage.getItem(AGENT_STORAGE_KEY);
    if (!raw) return [];
    parsed = JSON.parse(raw);
  } catch {
    try { storage.removeItem(AGENT_STORAGE_KEY); } catch { /* storage may be blocked */ }
    return [];
  }
  if (!isObject(parsed) || parsed.version !== AGENT_STORAGE_VERSION || !Array.isArray(parsed.agents)) {
    try { storage.removeItem(AGENT_STORAGE_KEY); } catch { /* storage may be blocked */ }
    return [];
  }
  const ids = new Set<string>();
  const desks = new Set<string>();
  const agents: AgentRecord[] = [];
  for (const candidate of parsed.agents) {
    if (!validRecord(candidate) || ids.has(candidate.id) || desks.has(candidate.workstationId) || agents.length >= AGENT_WORKSTATIONS.length) continue;
    ids.add(candidate.id);
    desks.add(candidate.workstationId);
    agents.push({ ...candidate, name: candidate.name.trim() });
  }
  if (agents.length !== parsed.agents.length) writeAgentRegistry(agents, storage);
  return agents;
}

export function writeAgentRegistry(agents: readonly AgentRecord[], storage = browserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AGENT_STORAGE_KEY, JSON.stringify({ version: AGENT_STORAGE_VERSION, agents }));
    return true;
  } catch { return false; }
}
