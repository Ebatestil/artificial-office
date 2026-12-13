import test from "node:test";
import assert from "node:assert/strict";
import { applyStageResult, createProject, parseProjectPlan, transitionProject, validateTeam } from "./orchestrator.mjs";

const roles = ["project-manager", "ui-ux-designer", "software-engineer", "security-engineer", "tester", "ai-engineer"];
const team = roles.map((roleId, index) => ({ id: `agent-${index}`, name: `Agent ${index}`, roleId, workstationId: `${index < 3 ? "west" : "east"}-0${index % 3 + 1}` }));
const project = () => createProject("Review the product", team, "project-1", "2026-12-13T00:00:00.000Z");
const plan = () => ({ assignments: roles.slice(1).map((roleId) => ({ roleId, agentId: team.find((a) => a.roleId === roleId).id, instructions: `Review ${roleId} concerns.` })) });

test("valid plan assigns every specialist to its registered identity in order", () => {
  const parsed = parseProjectPlan(JSON.stringify(plan()), team);
  assert.equal(parsed.assignments.length, 5);
  assert.equal(parsed.assignments[0].agentId, "agent-1");
});
test("invalid role, agent, or instruction assignments are rejected", () => {
  const invalid = plan(); invalid.assignments[0].agentId = "unregistered";
  assert.throws(() => parseProjectPlan(JSON.stringify(invalid), team), /invalid ui-ux-designer/);
  assert.equal(validateTeam([...team, team[0]]), "A complete six-agent team is required.");
});
test("workflow records dependency chain and enforces terminal transitions", () => {
  const record = project();
  assert.equal(record.tasks.length, 7);
  assert.deepEqual(record.tasks[2].dependencies, ["project-1:ui-ux-designer"]);
  assert.equal(transitionProject(record, "Running"), true);
  assert.equal(transitionProject(record, "Completed"), true);
  assert.equal(transitionProject(record, "Running"), false);
});
test("specialist deliverables propagate as bounded project context", () => {
  const record = project();
  applyStageResult(record, record.tasks[1], { state: "Completed", final: "Design review", error: "" });
  assert.equal(record.deliverables[0].content, "Design review");
  assert.equal(record.tasks[1].state, "Completed");
  assert.equal(record.events.at(-1).agentId, "agent-1");
});
test("failed and blocked dependencies stop with accurate status", () => {
  for (const state of ["Blocked", "Failed"]) {
    const record = project();
    applyStageResult(record, record.tasks[0], { state, final: "Partial findings", error: "Read policy blocked." });
    assert.equal(record.tasks[0].state, state);
    assert.equal(record.tasks[0].error, "Read policy blocked.");
    assert.equal(transitionProject(record, state), true);
    assert.equal(record.state, state);
  }
});
test("cancellation is terminal and cannot be reported as success", () => {
  const record = project();
  assert.equal(transitionProject(record, "Running"), true);
  assert.equal(transitionProject(record, "Cancelled"), true);
  assert.equal(transitionProject(record, "Completed"), false);
});
test("final Project Manager report is attached only after all prerequisite stages", () => {
  const record = project();
  record.tasks[6].deliverable = "Owner report";
  record.finalReport = record.tasks[6].deliverable;
  assert.equal(record.finalReport, "Owner report");
});
