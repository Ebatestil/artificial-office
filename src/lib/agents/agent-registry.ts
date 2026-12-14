import { AGENT_ROLE_REGISTRY, AGENT_ROLE_IDS, type AgentRoleId } from "@/lib/agent-roles";
import { AGENT_WORKSTATIONS, AGENT_WORKSTATION_CAPACITY, type WorkstationId } from "@/lib/game-config";

export type AgentLifecycleStatus = "Arriving" | "Navigating" | "Available" | "Relocating" | "Blocked" | "Leaving";
export type AgentExecutionStatus = "disconnected" | "connected";

export type AgentRecord = {
  id: string;
  name: string;
  roleId: AgentRoleId;
  modelPath: string;
  workstationId: WorkstationId;
  createdAt: string;
  lifecycleStatus: AgentLifecycleStatus;
  executionStatus: AgentExecutionStatus;
};

export type CreateAgentInput = { name: string; roleId: AgentRoleId; workstationId: WorkstationId };
export type RegistryErrorCode = "invalid-name" | "invalid-role" | "invalid-workstation" | "capacity" | "occupied" | "missing" | "duplicate-id";

export class AgentRegistryError extends Error {
  constructor(readonly code: RegistryErrorCode, message: string) { super(message); this.name = "AgentRegistryError"; }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `agent-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createAgentRecord(records: readonly AgentRecord[], input: CreateAgentInput, id = makeId(), createdAt = new Date().toISOString()): AgentRecord {
  const name = input.name.trim().slice(0, 40);
  if (!name) throw new AgentRegistryError("invalid-name", "Enter a name for the agent.");
  if (!AGENT_ROLE_IDS.includes(input.roleId)) throw new AgentRegistryError("invalid-role", "Select a valid agent role.");
  if (!AGENT_WORKSTATIONS.some((station) => station.id === input.workstationId)) throw new AgentRegistryError("invalid-workstation", "Select a regular workstation.");
  if (records.length >= AGENT_WORKSTATION_CAPACITY) throw new AgentRegistryError("capacity", "All regular workstations are occupied.");
  if (records.some((record) => record.workstationId === input.workstationId)) throw new AgentRegistryError("occupied", "That workstation is already occupied.");
  if (!id || records.some((record) => record.id === id)) throw new AgentRegistryError("duplicate-id", "Could not create a unique agent ID.");
  const role = AGENT_ROLE_REGISTRY[input.roleId];
  return { id, name, roleId: role.id, modelPath: role.modelPath, workstationId: input.workstationId, createdAt, lifecycleStatus: "Arriving", executionStatus: "disconnected" };
}

export function renameAgentRecord(records: readonly AgentRecord[], id: string, name: string): AgentRecord[] {
  const cleaned = name.trim().slice(0, 40);
  if (!cleaned) throw new AgentRegistryError("invalid-name", "Agent name cannot be empty.");
  if (!records.some((record) => record.id === id)) throw new AgentRegistryError("missing", "Agent no longer exists.");
  return records.map((record) => record.id === id ? { ...record, name: cleaned } : record);
}

export function reassignAgentRecord(records: readonly AgentRecord[], id: string, workstationId: WorkstationId): AgentRecord[] {
  const current = records.find((record) => record.id === id);
  if (!current) throw new AgentRegistryError("missing", "Agent no longer exists.");
  if (!AGENT_WORKSTATIONS.some((station) => station.id === workstationId)) throw new AgentRegistryError("invalid-workstation", "Select a regular workstation.");
  if (records.some((record) => record.id !== id && record.workstationId === workstationId)) throw new AgentRegistryError("occupied", "That workstation is already occupied.");
  return records.map((record) => record.id === id ? { ...record, workstationId } : record);
}

export function removeAgentRecord(records: readonly AgentRecord[], id: string): AgentRecord[] {
  if (!records.some((record) => record.id === id)) throw new AgentRegistryError("missing", "Agent no longer exists.");
  return records.filter((record) => record.id !== id);
}

export function firstAvailableWorkstation(records: readonly AgentRecord[]): WorkstationId | undefined {
  return AGENT_WORKSTATIONS.find((station) => !records.some((record) => record.workstationId === station.id))?.id;
}
