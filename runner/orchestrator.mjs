export const PROJECT_STAGES = Object.freeze([
  "project-manager-plan",
  "ui-ux-designer",
  "software-engineer",
  "security-engineer",
  "tester",
  "ai-engineer",
  "project-manager-report",
]);
export const PROJECT_AGENT_BEHAVIORS = Object.freeze(["Walking", "Talking", "Receiving", "Working", "Reporting", "WaitingForOwner", "ReturningToDesk"]);

const SPECIALIST_ROLES = PROJECT_STAGES.slice(1, -1);
const ACTIVE = new Set(["Queued", "Running"]);

export function validateTeam(team) {
  if (!Array.isArray(team) || team.length !== 6) return "A complete six-agent team is required.";
  const ids = new Set();
  const roles = new Set();
  const desks = new Set();
  for (const agent of team) {
    if (!agent || typeof agent.id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(agent.id) || ids.has(agent.id)) return "Team agent IDs must be unique valid registered IDs.";
    if (typeof agent.name !== "string" || !agent.name.trim() || agent.name.trim().length > 40) return "Every team agent must have a valid name.";
    if (!SPECIALIST_ROLES.includes(agent.roleId) && agent.roleId !== "project-manager") return "Team contains an unsupported role.";
    if (roles.has(agent.roleId)) return "The full team requires one agent for each supported role.";
    if (typeof agent.workstationId !== "string" || !/^(west|east)-0[1-3]$/.test(agent.workstationId) || desks.has(agent.workstationId)) return "Team workstations must be unique regular desks.";
    ids.add(agent.id); roles.add(agent.roleId); desks.add(agent.workstationId);
  }
  return null;
}

export function parseProjectPlan(text, team) {
  let value;
  try {
    const normalized = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    value = JSON.parse(normalized);
  } catch { throw new Error("Project Manager did not return a valid JSON plan."); }
  if (!value || typeof value !== "object" || !Array.isArray(value.assignments) || value.assignments.length !== 5) throw new Error("Project plan must assign all five specialists.");
  const byRole = new Map(team.map((agent) => [agent.roleId, agent]));
  const assignments = [];
  for (let i = 0; i < SPECIALIST_ROLES.length; i += 1) {
    const assignment = value.assignments[i];
    const roleId = SPECIALIST_ROLES[i];
    const agent = byRole.get(roleId);
    if (!assignment || assignment.roleId !== roleId || assignment.agentId !== agent?.id || typeof assignment.instructions !== "string" || !assignment.instructions.trim() || assignment.instructions.length > 1200) {
      throw new Error(`Project plan contains an invalid ${roleId} assignment.`);
    }
    assignments.push({ roleId, agentId: agent.id, instructions: assignment.instructions.trim() });
  }
  return { summary: typeof value.summary === "string" ? value.summary.slice(0, 1200) : "", assignments };
}

export function createProject(objective, team, id, createdAt = new Date().toISOString()) {
  const cleanObjective = typeof objective === "string" ? objective.trim() : "";
  if (!cleanObjective || cleanObjective.length > 4000) throw new Error("Project objective must contain 1-4000 characters.");
  const teamError = validateTeam(team);
  if (teamError) throw new Error(teamError);
  return {
    id, objective: cleanObjective, assignedAgentIds: team.map((agent) => agent.id), currentStage: "project-manager-plan",
    state: "Queued", tasks: PROJECT_STAGES.map((stage, index) => ({ id: `${id}:${stage}`, stage, roleId: index === 0 || index === 6 ? "project-manager" : stage, agentId: index === 0 || index === 6 ? team.find((agent) => agent.roleId === "project-manager").id : team.find((agent) => agent.roleId === stage).id, state: "Queued", dependencies: index === 0 ? [] : [`${id}:${PROJECT_STAGES[index - 1]}`], deliverable: "", events: [] })), deliverables: [], events: [], finalReport: "", createdAt, completedAt: null,
  };
}

export function transitionProject(project, state, detail = {}) {
  const allowed = {
    Queued: ["Running", "Cancelled", "Failed", "Blocked"],
    Running: ["Completed", "Cancelled", "Failed", "Blocked"],
    Completed: [], Cancelled: [], Failed: [], Blocked: [],
  };
  if (!allowed[project.state]?.includes(state)) return false;
  project.state = state;
  if (["Completed", "Cancelled", "Failed", "Blocked"].includes(state)) project.completedAt = new Date().toISOString();
  project.events.push({ type: `Project${state}`, timestamp: new Date().toISOString(), ...detail });
  return true;
}

export function appendProjectEvent(project, type, detail = {}) {
  const event = { type, timestamp: new Date().toISOString(), ...detail };
  project.events.push(event);
  if (project.events.length > 500) project.events.shift();
  return event;
}

export function applyStageResult(project, task, result) {
  if (!project || !task || !result || !["Completed", "Blocked", "Failed", "Cancelled"].includes(result.state)) throw new Error("Invalid orchestration stage result.");
  task.state = result.state;
  task.deliverable = typeof result.final === "string" ? result.final.slice(0, 12000) : "";
  task.error = typeof result.error === "string" ? result.error.slice(0, 4000) : "";
  task.completedAt = new Date().toISOString();
  if (task.deliverable) project.deliverables.push({ taskId: task.id, roleId: task.roleId, agentId: task.agentId, content: task.deliverable });
  const behavior = result.state === "Completed" ? task.stage === "project-manager-report" ? "Reporting" : "ReturningToDesk" : "WaitingForOwner";
  appendProjectEvent(project, result.state === "Completed" ? "TaskCompleted" : result.state === "Blocked" ? "TaskBlocked" : result.state === "Cancelled" ? "TaskCancelled" : "TaskFailed", { taskId: task.id, agentId: task.agentId, roleId: task.roleId, behavior });
  return task.state;
}

export function currentProjectTask(project) {
  return project?.tasks.find((task) => ACTIVE.has(task.state)) ?? project?.tasks.find((task) => task.state === "Queued") ?? null;
}
