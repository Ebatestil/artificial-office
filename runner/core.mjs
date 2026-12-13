import { timingSafeEqual } from "node:crypto";
import { realpath } from "node:fs/promises";


export const TASK_STATES = Object.freeze(["Disconnected", "Idle", "Queued", "Running", "Completed", "Blocked", "Failed", "Cancelled"]);
export const MAX_PROMPT_LENGTH = 4000;
export const SUPPORTED_AGENT_ROLES = Object.freeze(["project-manager", "security-engineer", "software-engineer", "ui-ux-designer", "tester", "ai-engineer"]);
const REDACTORS = [
  [/\bsk-[A-Za-z0-9_-]{20,}\b/g, "[REDACTED]"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[REDACTED]"],
  [/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]"],
  [/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|password)\s*[=:]\s*)[^\s,;]+/gi, "$1[REDACTED]"],
];

export async function canonicalWorkspace(approvedRoot, requestedRoot = approvedRoot) {
  const root = await realpath(approvedRoot);
  const requested = await realpath(requestedRoot);
  const normalize = (value) => process.platform === "win32" ? value.toLowerCase() : value;
  if (normalize(root) !== normalize(requested)) throw new Error("Workspace must resolve to the approved project root.");
  return root;
}

export function validatePrompt(prompt) {
  if (typeof prompt !== "string") return "Task prompt must be text.";
  const cleaned = prompt.trim();
  if (!cleaned || cleaned.length > MAX_PROMPT_LENGTH) return `Task prompt must contain 1–${MAX_PROMPT_LENGTH} characters.`;
  return null;
}

export function validateAgentIdentity(body) {
  if (typeof body?.agentId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(body.agentId)) return "A valid registered agent ID is required.";
  if (typeof body?.agentName !== "string" || !body.agentName.trim() || body.agentName.trim().length > 40 || /[\u0000-\u001f\u007f]/.test(body.agentName)) return "A valid agent name of 1–40 characters is required.";
  if (!SUPPORTED_AGENT_ROLES.includes(body?.role)) return "Unsupported agent role.";
  if (typeof body?.workstationId !== "string" || !/^(?:west|east)-0[1-3]$/.test(body.workstationId)) return "A valid assigned regular workstation is required.";
  return null;
}

export function sanitizeText(value) {
  return REDACTORS.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), String(value));
}

export function parseJsonLine(line) {
  try {
    const event = JSON.parse(line);
    if (!event || typeof event !== "object" || typeof event.type !== "string") return null;
    const clean = (value) => {
      if (typeof value === "string") return sanitizeText(value.length > 8000 ? `${value.slice(0, 8000)} [truncated]` : value);
      if (Array.isArray(value)) return value.map(clean);
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item)]));
      return value;
    };
    return clean(event);
  } catch { return null; }
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isLoopback(address = "") {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

export function isAllowedOrigin(origin) {
  return [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3100",
    "http://127.0.0.1:3100",
  ].includes(origin);
}

export function transitionTask(task, next) {
  const allowed = {
    Queued: ["Running", "Completed", "Blocked", "Failed", "Cancelled"],
    Running: ["Completed", "Blocked", "Failed", "Cancelled"],
  };
  if (!allowed[task.state]?.includes(next)) return false;
  task.state = next;
  return true;
}
