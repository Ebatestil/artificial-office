export const EXECUTION_STATES = ["Disconnected", "Idle", "Queued", "Running", "Completed", "Blocked", "Failed", "Cancelled"] as const;
export type ExecutionState = (typeof EXECUTION_STATES)[number];
export type ExecutionEvent = { type: string; [key: string]: unknown };
export type RunnerTask = { id: string; agentId: string; agentName: string; role: string; workstationId: string; state: ExecutionState; final: string; error: string; events: number; createdAt: string };
