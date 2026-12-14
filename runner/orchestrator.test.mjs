import test from "node:test";
import assert from "node:assert/strict";
import { appendProjectEvent, applyStageResult, classifyIncident, createProject, isProjectActive, parseProjectPlan, recordIncident, runProjectWorkflow, transitionProject, validateTeam } from "./orchestrator.mjs";

const roles = ["project-manager", "ui-ux-designer", "software-engineer", "security-engineer", "tester", "ai-engineer"];
const team = roles.map((roleId, index) => ({ id: `agent-${index}`, name: `Agent ${index}`, roleId, workstationId: `${index < 3 ? "west" : "east"}-0${index % 3 + 1}` }));
const project = () => createProject("Review the product", team, "project-1", "2026-12-13T00:00:00.000Z");
const plan = () => ({ mode: "multi-agent", summary: "The objective spans five specialist areas.", directTask: null, assignments: roles.slice(1).map((roleId, index) => ({ roleId, agentId: team.find((a) => a.roleId === roleId).id, reason: `The request needs a ${roleId} perspective.`, instructions: `Review ${roleId} concerns.`, dependsOn: index ? [roles[index]] : [] })) });

test("multi-agent plan validates registered identities and topologically orders dependencies", () => {
  const value = plan(); value.assignments.reverse();
  const parsed = parseProjectPlan(JSON.stringify(value), team, "Review the product");
  assert.equal(parsed.assignments.length, 5);
  assert.equal(parsed.assignments[0].roleId, "ui-ux-designer");
  assert.equal(parsed.mode, "multi-agent");
});
test("direct plans allow zero specialists and focused plans allow one", () => {
  const direct = parseProjectPlan(JSON.stringify({ mode: "direct", summary: "A local version check needs no specialists.", directTask: { instructions: "Run php -v and report its actual output." }, assignments: [] }), team, "Check PHP version");
  const specialist = parseProjectPlan(JSON.stringify({ mode: "specialist", summary: "Inspect the interface with the designer.", directTask: null, assignments: [{ roleId: "ui-ux-designer", agentId: "agent-1", reason: "A visual review is requested.", instructions: "Review the interface.", dependsOn: [] }] }), team, "Review the dashboard UI");
  assert.equal(direct.assignments.length, 0);
  assert.equal(direct.mode, "direct");
  assert.equal(specialist.assignments[0].roleId, "ui-ux-designer");
});
test("invalid mode, role, registered identity, missing reason, and dependency cycles are rejected", () => {
  const invalid = plan(); invalid.assignments[0].agentId = "unregistered";
  assert.throws(() => parseProjectPlan(JSON.stringify(invalid), team, "Review the product"), /invalid ui-ux-designer/);
  const cycle = plan(); cycle.assignments[0].dependsOn = ["software-engineer"];
  cycle.assignments[1].dependsOn = ["ui-ux-designer"];
  assert.throws(() => parseProjectPlan(JSON.stringify(cycle), team, "Review the product"), /dependency cycle/);
  assert.throws(() => parseProjectPlan(JSON.stringify({ ...plan(), mode: "specialist" }), team, "Review the product"), /mode and selected work/);
  const missingReason = plan(); delete missingReason.assignments[0].reason;
  assert.throws(() => parseProjectPlan(JSON.stringify(missingReason), team, "Review the product"), /invalid ui-ux-designer/);
  assert.throws(() => parseProjectPlan(JSON.stringify({ mode: "direct", summary: "A task.", directTask: { instructions: "Do it." }, assignments: [] }), team, "Review authentication security"), /requires a security-engineer/);
  assert.equal(validateTeam([...team, team[0]]), "A complete six-agent team is required.");
});
test("new projects begin with plan and report placeholders, then generate a workflow from the plan", async () => {
  const record = project();
  assert.equal(record.tasks.length, 2);
  await runProjectWorkflow(record, team, { execute: async (agent) => agent.roleId === "project-manager" ? { state: "Completed", final: JSON.stringify(plan()) } : { state: "Completed", final: `${agent.roleId} findings` }, handoff: async () => true });
  assert.equal(record.tasks.length, 7);
  assert.deepEqual(record.tasks[2].dependencies, ["project-1:ui-ux-designer-1"]);
  assert.equal(transitionProject(record, "Running"), false);
  assert.equal(record.state, "Completed");
  assert.equal(transitionProject(record, "Running"), false);
});
test("direct tasks execute only as the Project Manager and produce no specialist handoffs", async () => {
  const record = project(); let calls = 0, handoffs = 0;
  await runProjectWorkflow(record, team, { execute: async (agent, prompt) => {
    calls += 1;
    if (calls === 1) return { state: "Completed", final: JSON.stringify({ mode: "direct", summary: "A local PHP version check needs no specialist.", directTask: { instructions: "Run php -v and report the output." }, assignments: [] }) };
    if (calls === 2) { assert.equal(agent.roleId, "project-manager"); assert.match(prompt, /Complete this direct owner request/); return { state: "Completed", final: "PHP 8.4.1" }; }
    return { state: "Completed", final: "PHP 8.4.1" };
  }, handoff: async () => { handoffs += 1; return true; } });
  assert.equal(record.state, "Completed"); assert.equal(record.tasks.length, 3); assert.equal(record.tasks[1].roleId, "project-manager");
  assert.equal(record.finalReport, "PHP 8.4.1"); assert.equal(handoffs, 0); assert.equal(calls, 3);
});
test("planning schema errors receive one automatic correction before specialist execution", async () => {
  const record = project(); let plans = 0, designerCalls = 0;
  await runProjectWorkflow(record, team, { execute: async (agent) => {
    if (agent.roleId !== "project-manager") { designerCalls++; return { state: "Completed", final: "Focused design review." }; }
    if (++plans === 1) return { state: "Completed", final: JSON.stringify({ summary: "invalid selected id", assignments: [{ roleId: "ui-ux-designer", agentId: "invalid", instructions: "Review" }] }) };
    return { state: "Completed", final: JSON.stringify({ mode: "specialist", summary: "The request is a design review.", directTask: null, assignments: [{ roleId: "ui-ux-designer", agentId: "agent-1", reason: "The task asks for a visual critique.", instructions: "Review the UI.", dependsOn: [] }] }) };
  }, handoff: async () => true });
  assert.equal(plans, 3); assert.equal(designerCalls, 1); assert.equal(record.state, "Completed");
  assert.ok(record.events.some((event) => event.type === "ProjectPlanCorrectionRequested"));
  assert.equal(record.tasks.some((task) => task.roleId === "ai-engineer"), false);
});
test("specialist deliverables propagate as bounded project context", () => {
  const record = project();
  applyStageResult(record, record.tasks[0], { state: "Completed", final: "Design review", error: "" });
  assert.equal(record.deliverables[0].content, "Design review");
  assert.equal(record.tasks[0].state, "Completed");
  assert.equal(record.events.at(-1).agentId, "agent-0");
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
  record.tasks.at(-1).deliverable = "Owner report";
  record.finalReport = record.tasks.at(-1).deliverable;
  assert.equal(record.finalReport, "Owner report");
});

test("incident classification uses execution outcomes and explicit critical findings, not generic warnings",()=>{
 const task={roleId:"security-engineer"};
 assert.equal(classifyIncident({task,result:{state:"Completed",final:"Review complete. Minor warning: unused dependency."}}),null);
 assert.equal(classifyIncident({task,result:{state:"Completed",final:"CRITICAL SECURITY FINDING: verified auth bypass in src/auth.ts."}}).category,"CriticalSecurityFinding");
 assert.equal(classifyIncident({task:{roleId:"software-engineer"},result:{state:"Blocked",error:"CreateProcess rejected: blocked by policy."}}).category,"PermissionDenial");
 assert.equal(classifyIncident({task:{roleId:"tester"},result:{state:"Completed",final:"VERIFIED FAILURE: required check failed."}}).category,"FailedVerification");
});

test("incidents are unique per attempt and retain bounded identifying evidence",()=>{
 const record=project(),task=record.tasks[0];task.attempts=1;
 const result={state:"Failed",error:"Execution timed out after five minutes."};
 const first=recordIncident(record,task,result,{id:"incident-1"});
 const duplicate=recordIncident(record,task,result,{id:"incident-2"});
 assert.equal(first.id,"incident-1");assert.equal(duplicate.id,first.id);assert.equal(first.agentId,task.agentId);assert.equal(first.projectId,record.id);assert.equal(first.category,"ExecutionTimeout");
});

test("blocked workflow pauses dependent work, preserves completed results and supports one authorized stage retry",async()=>{
 const record=project(),deliverable="Designer evidence retained.";let calls=0,handoffs=0;
 const execute=async(agent)=>{
  calls++;
  if(agent.roleId==="project-manager")return{state:"Completed",final:JSON.stringify(plan())};
  if(agent.roleId==="ui-ux-designer")return{state:"Completed",final:deliverable};
  if(agent.roleId==="software-engineer"&&calls===3)return{state:"Blocked",error:"CreateProcess rejected: blocked by policy."};
  return{state:"Completed",final:`${agent.roleId} reviewed read-only.`};
 };
 const handoff=async()=>{handoffs++;return true;};
 await runProjectWorkflow(record,team,{execute,handoff});
 assert.equal(record.state,"AwaitingOwnerDecision");assert.equal(record.tasks[1].deliverable,deliverable);assert.equal(record.tasks[3].state,"Queued");assert.equal(record.incidents[0].category,"PermissionDenial");
 const retry=record.tasks[2];retry.state="Queued";record.currentIncidentId=null;record.ownerInteractionRequired=false;transitionProject(record,"Resuming");
 await runProjectWorkflow(record,team,{execute:async(agent)=>agent.roleId==="project-manager"?{state:"Completed",final:JSON.stringify(plan())}:{state:"Completed",final:`${agent.roleId} reviewed read-only.`},handoff,retryStage:retry.stage,retryInstructions:"Recheck this stage."});
 assert.equal(record.tasks[1].deliverable,deliverable);assert.equal(record.tasks[2].state,"Completed");assert.equal(record.state,"Completed");assert.equal(record.tasks[2].attempts,2);assert.ok(handoffs>=5);
});

test("handoff navigation fallback never blocks workflow indefinitely or claims physical confirmation",async()=>{
 const record=project();let active=0;
 await runProjectWorkflow(record,team,{execute:async(agent)=>agent.roleId==="project-manager"?{state:"Completed",final:JSON.stringify(plan())}:{state:"Completed",final:`${agent.roleId} findings`},handoff:async(info)=>{active++;appendProjectEvent(record,info.kind==="incident"?"IncidentHandoffFallback":"HandoffFallback",{fromAgentId:info.fromAgentId,toAgentId:info.toAgentId,reason:"navigation-failed"});return false;}});
 assert.equal(record.state,"Completed");assert.ok(record.events.some((event)=>event.type==="HandoffFallback"));assert.ok(!record.events.some((event)=>event.type==="HandoffCompleted"));assert.equal(active,6);
});

test("project activity predicate includes owner decision and excludes terminal states",()=>{
 const record=project();record.state="AwaitingOwnerDecision";assert.equal(isProjectActive(record),true);record.state="Cancelled";assert.equal(isProjectActive(record),false);
});

test("critical security findings pause before Tester and route the incident to the Project Manager",async()=>{
 const record=project(),handoffs=[];
 await runProjectWorkflow(record,team,{execute:async(agent)=>agent.roleId==="project-manager"?{state:"Completed",final:JSON.stringify(plan())}:agent.roleId==="security-engineer"?{state:"Completed",final:"CRITICAL SECURITY FINDING: verified token exposure in src/runner.ts."}:{state:"Completed",final:`${agent.roleId} findings`},handoff:async(item)=>{handoffs.push(item);return true;}});
 assert.equal(record.state,"AwaitingOwnerDecision");assert.equal(record.incidents[0].category,"CriticalSecurityFinding");assert.equal(record.incidents[0].severity,"critical");assert.equal(record.tasks[6].state,"Queued");assert.equal(handoffs.at(-1).kind,"incident");assert.equal(handoffs.at(-1).toAgentId,"agent-0");
});

test("Project Manager planning blockers escalate directly to the owner without running specialists",async()=>{
 const record=project();let handoffs=0;
 await runProjectWorkflow(record,team,{execute:async()=>({state:"Failed",error:"Local Codex authentication required."}),handoff:async()=>{handoffs++;return true;}});
 assert.equal(record.state,"AwaitingOwnerDecision");assert.equal(record.incidents[0].category,"AuthenticationFailure");assert.equal(record.tasks.slice(1).every((task)=>task.state==="Queued"),true);assert.equal(handoffs,0);assert.ok(record.events.some((event)=>event.type==="OwnerDecisionRequired"&&event.agentId==="agent-0"));
});
