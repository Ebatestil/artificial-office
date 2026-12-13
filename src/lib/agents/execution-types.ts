export const EXECUTION_STATES = ["Disconnected", "Idle", "Queued", "Running", "Completed", "Blocked", "Failed", "Cancelled"] as const;
export type ExecutionState = (typeof EXECUTION_STATES)[number];
export type ExecutionEvent = { type: string; [key: string]: unknown };
export type RunnerTask = { id: string; agentId: string; agentName: string; role: string; workstationId: string; state: ExecutionState; final: string; error: string; events: number; createdAt: string };
export type ProjectTask = { id: string; stage: string; roleId: string; agentId: string; state: ExecutionState; dependencies: string[]; deliverable: string; error: string; events?: ExecutionEvent[] };
export type ProjectDeliverable = { taskId: string; roleId: string; agentId: string; content: string };
export type ProjectRecord = { id: string; objective: string; assignedAgentIds: string[]; currentStage: string; state: ExecutionState; tasks: ProjectTask[]; deliverables: ProjectDeliverable[]; events: number; finalReport: string; createdAt: string; completedAt: string | null };
