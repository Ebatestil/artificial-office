import { spawn } from "node:child_process";
import { createServer as httpServer } from "node:http";
import { randomBytes } from "node:crypto";
import { existsSync, unlinkSync } from "node:fs";
import { realpath, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalWorkspace, isAllowedOrigin, isLoopback, parseJsonLine, safeEqual, sanitizeText, SUPPORTED_AGENT_ROLES, transitionTask, validateAgentIdentity, validatePrompt } from "./core.mjs";
import { appendProjectEvent, createProject, isProjectActive, runProjectWorkflow, transitionProject, validateTeam } from "./orchestrator.mjs";
import { localModels } from "./models.mjs";
import { localPairingPath } from "./local-pairing.mjs";

import { createProjectHub, pickProjectFolder } from "./project-hub.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = await realpath(path.resolve(here, ".."));
const DEFAULT_PORT = 4179;
export const ROLE_INSTRUCTION_FILES = Object.freeze({
  "project-manager": "project-manager.md",
  "security-engineer": "security-engineer.md",
  "software-engineer": "software-engineer.md",
  "ui-ux-designer": "ui-ux-designer.md",
  tester: "tester.md",
  "ai-engineer": "ai-engineer.md",
});

function resolveCodexEntry(env = process.env) {
  if (env.CODEX_CLI_ENTRY && existsSync(env.CODEX_CLI_ENTRY)) return env.CODEX_CLI_ENTRY;
  for (const entry of (env.PATH ?? "").split(path.delimiter)) {
    const candidates = process.platform === "win32"
      ? ["codex.ps1", "codex.cmd"].map((name) => path.join(entry, name))
      : [path.join(entry, "codex")];
    for (const shim of candidates) {
      if (!existsSync(shim)) continue;
      const bin = path.join(path.dirname(shim), "node_modules", "@openai", "codex", "bin", "codex.js");
      if (existsSync(bin)) return bin;
    }
  }
  throw new Error("Codex CLI entry point was not found. Install the official Codex CLI or set CODEX_CLI_ENTRY.");
}

export function safeChildEnv(env = process.env) {
  // Preserve Windows/Git Bash path and saved CLI profile, never arbitrary credentials.
  const allowed = ["PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOME", "CODEX_HOME", "HOMEDRIVE", "HOMEPATH", "SHELL", "MSYSTEM", "MSYSTEM_CARCH", "MSYSTEM_CHOST", "CODEX_MANAGED_BY_NPM", "CODEX_MANAGED_PACKAGE_ROOT"];
  return Object.fromEntries(allowed.filter((key) => env[key]).map((key) => [key, env[key]]));
}

function readLoginStatus(entry, env) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [entry, "login", "status"],
      {
        cwd: PROJECT_ROOT,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill();
      resolve(false);
    }, 15000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", () => {
      clearTimeout(timer);
      resolve(false);
    });

    child.on("close", (code) => {
      clearTimeout(timer);

      const output = stdout + "\n" + stderr;

      const authenticated =
        code === 0 &&
        /^[ \t]*Logged in(?: using [^\r\n]+)?[ \t]*\r?$/im.test(output);

      console.log(
        "[Codex authentication] " +
        (authenticated ? "Authenticated" : "Not authenticated")
      );

      resolve(authenticated);
    });
  });
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(data), "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(data);
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 12_000) throw new Error("Request is too large.");
  }
  return JSON.parse(body || "{}");
}

function stopProcessTree(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") spawn(path.join(process.env.SYSTEMROOT ?? "C:\\Windows", "System32", "taskkill.exe"), ["/PID", String(child.pid), "/T", "/F"], { shell: false, windowsHide: true, stdio: "ignore" });
  else { try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); } }
}

export async function createRunner({ port = DEFAULT_PORT, token = randomBytes(32).toString("hex"), projectRoot = PROJECT_ROOT, entry = resolveCodexEntry(), env = safeChildEnv(), login = null, spawnProcess = spawn, stopProcess = stopProcessTree, hubDirectory } = {}) {
  let workspace = await canonicalWorkspace(PROJECT_ROOT, projectRoot);
  let hub, office, hubPromise; const officeContexts = new Map();
  const getHub = () => { if (!hubPromise) hubPromise=(async()=>{hub=await createProjectHub(PROJECT_ROOT,hubDirectory);office=hub.initial;const saved=await hub.readChat(office.id);if(saved&&!chat.messages.length){chat.threadId=saved.threadId;chat.messages=saved.messages??[];chat.model=saved.model??"";}return hub;})();return hubPromise; };
  let signedIn = login ?? await readLoginStatus(entry, env);
  let task = { current: null };
  let project = { current: null, team: null };
  let chat = { state: "Idle", threadId: null, messages: [], child: null, error: "", model: "", timer: null, team: [], workerEvents: [], workers: {}, workerDetails: {}, workerChildren: new Set(), turn: "" };
  const stopProject = (record, state, taskRecord = null, detail = {}) => {
    const reason = taskRecord?.error || detail.error || `The ${record.currentStage} stage ended with status ${state}.`;
    record.finalReport = `Project ${state.toLowerCase()} at ${record.currentStage}. ${reason} Completed specialist deliverables are listed above; no final Project Manager consolidation was produced.`;
    transitionProject(record, state, { stage: record.currentStage, ...detail });
  };

  const beginHandoff = async (record, { fromAgentId, toAgentId, taskId, kind = "normal", incidentId = null }) => {
    if (record.state === "Running" || record.state === "Resuming") transitionProject(record, "Handoff");
    const event = appendProjectEvent(record, kind === "incident" ? "IncidentHandoffStarted" : "HandoffStarted", {
      agentId: fromAgentId, fromAgentId, toAgentId, taskId, incidentId,
      fromWorkstationId: project.team?.find((agent) => agent.id === fromAgentId)?.workstationId,
      toWorkstationId: project.team?.find((agent) => agent.id === toAgentId)?.workstationId,
      behavior: kind === "incident" ? "WalkingToManager" : "WalkingToAgent", sourceBehavior: kind === "incident" ? "WalkingToManager" : "WalkingToAgent", targetBehavior: "Listening",
      speech: kind === "incident" ? "Reporting an issue." : "Your task is ready.",
    });
    return new Promise((resolve) => {
      const waiter = { eventId: event.id, participants: new Set([fromAgentId, toAgentId]), acknowledgements: new Set(), resolve, timer: null, kind, fromAgentId, toAgentId, taskId, incidentId, settled: false };
      waiter.timer = setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true; record.handoffWaiters.delete(event.id);
        appendProjectEvent(record, kind === "incident" ? "IncidentHandoffFallback" : "HandoffFallback", { fromAgentId, toAgentId, taskId, incidentId, reason: "browser-or-navigation-timeout", speech: "Handoff could not be confirmed." });
        if (record.state === "Handoff") transitionProject(record, "Running");
        resolve(false);
      }, 15_000);
      record.handoffWaiters.set(event.id, waiter);
    });
  };

  const finishHandoff = (record, waiter, success, reason = "") => {
    if (waiter.settled) return;
    waiter.settled = true; clearTimeout(waiter.timer); record.handoffWaiters.delete(waiter.eventId);
    if (success) {
      appendProjectEvent(record, waiter.kind === "incident" ? "IncidentHandoffCompleted" : "HandoffCompleted", { fromAgentId: waiter.fromAgentId, toAgentId: waiter.toAgentId, taskId: waiter.taskId, incidentId: waiter.incidentId, sourceBehavior: "ReturningToDesk", targetBehavior: "Receiving" });
      if (record.state === "Handoff") transitionProject(record, "Running");
    } else {
      appendProjectEvent(record, waiter.kind === "incident" ? "IncidentHandoffFallback" : "HandoffFallback", { fromAgentId: waiter.fromAgentId, toAgentId: waiter.toAgentId, taskId: waiter.taskId, incidentId: waiter.incidentId, reason: sanitizeText(reason || "navigation-failed"), speech: "Handoff could not be confirmed." });
      if (record.state === "Handoff") transitionProject(record, "Running");
    }
    waiter.resolve(success);
  };

  const execute = (identity, prompt, projectRecord = null) => new Promise((resolve) => {
    const stageRecord = projectRecord?.tasks.find((item) => item.stage === projectRecord.currentStage);
    const current = { id: randomBytes(16).toString("hex"), ...(projectRecord ? { projectId: projectRecord.id, projectRecord, projectTask: stageRecord } : {}), agentId: identity.id, agentName: identity.name, role: identity.roleId, workstationId: identity.workstationId, state: "Queued", events: [], final: "", error: "", createdAt: new Date().toISOString(), child: null, stopProcess, timer: null, buffer: "" };
    if (projectRecord) { stageRecord.attempts += 1; projectRecord.currentExecutionId = current.id; stageRecord.executionId = current.id; }
    task.current = current;
    const roleFile = ROLE_INSTRUCTION_FILES[identity.roleId];
    readFile(path.join(here, "roles", roleFile), "utf8").then((text) => {
      const taskInstructions = `Registered agent ID: ${identity.id}\nAgent name: ${identity.name}\nRole ID: ${identity.roleId}\nAssigned workstation: ${identity.workstationId}\n\n${text.trim()}\n\nUser-submitted read-only task:\n${prompt}`;
      const args = [entry, "exec", "--json", "--sandbox", "read-only", "--config", 'approval_policy="never"', "--config", 'web_search="disabled"', "--config", "mcp_servers={}", "--ephemeral", ...(projectRecord?.model ? ["--model", projectRecord.model] : []), "-C", workspace, taskInstructions];
      let child;
      try { child = spawnProcess(process.execPath, args, { cwd: workspace, shell: false, windowsHide: true, detached: process.platform !== "win32", env, stdio: ["ignore", "pipe", "pipe"] }); }
      catch (error) { transitionTask(current, "Failed"); current.error = sanitizeText(error.message); if (projectRecord?.currentExecutionId === current.id) projectRecord.currentExecutionId = null; resolve(current); return; }
      current.child = child;
      current.timer = setTimeout(() => { if (transitionTask(current, "Failed")) { current.error = "Execution timed out."; stopProcess(child); } }, 5 * 60 * 1000);
      append(current, { type: "runner.started", timestamp: new Date().toISOString() });
      child.stdout.on("data", (chunk) => consumeLines(current, chunk));
      child.stderr.on("data", (chunk) => {
        const detail = sanitizeText(chunk.toString());
        if (/configured to ask a human for approval|immediately rejects approval requests|approval request failed/i.test(detail)) { current.policyBlocked = true; current.error = detail.slice(-4000); }
        else if (/error|failed|denied|blocked by policy/i.test(detail)) current.error = sanitizeText((current.error + detail).slice(-4000));
      });
      child.on("error", (error) => { current.error = sanitizeText(error.message); transitionTask(current, "Failed"); clearTimeout(current.timer); append(current, { type: "runner.error", message: current.error }); if (projectRecord?.currentExecutionId === current.id) projectRecord.currentExecutionId = null; resolve(current); });
      child.on("close", (code) => {
        clearTimeout(current.timer); flushLines(current);
        if (current.state !== "Cancelled" && current.state !== "Failed") {
          if (current.policyBlocked) { current.state = "Blocked"; current.error ||= "Codex could not access a required file because local execution policy blocked the read."; }
          else if (current.fileReadRefused) { transitionTask(current, "Failed"); current.error ||= "Codex returned without reading the requested files."; }
          else if (code === 0 && current.turnCompleted) transitionTask(current, "Completed");
          else { transitionTask(current, "Failed"); if (!current.error) current.error = code === 0 ? "Codex exited without a successful turn.completed event." : `Codex exited with code ${code}.`; }
        }
        append(current, { type: "runner.finished", exitCode: code, state: current.state });
        if (projectRecord?.currentExecutionId === current.id) projectRecord.currentExecutionId = null;
        resolve(current);
      });
    }).catch((error) => { current.state = "Failed"; current.error = sanitizeText(error.message); if (projectRecord?.currentExecutionId === current.id) projectRecord.currentExecutionId = null; resolve(current); });
  });

  const runProject = (record, team, options = {}) => runProjectWorkflow(record, team, { ...options, execute, handoff: (handoff) => beginHandoff(record, handoff) });

  const server = httpServer(async (req, res) => {
    const host = req.headers.host ?? "";
    const activePort = port === 0 ? server.address()?.port : port;
    const localHost = host === `127.0.0.1:${activePort}` || host === `localhost:${activePort}`;
    if (!localHost || !isLoopback(req.socket.remoteAddress)) return send(res, 403, { error: "Loopback access only." });
    const origin = req.headers.origin;
    if (req.method === "OPTIONS") {
      if (!isAllowedOrigin(origin)) return send(res, 403, { error: "Local development origin required." });
      res.writeHead(204, { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type", "vary": "Origin" });
      return res.end();
    }
    if (origin && !isAllowedOrigin(origin)) return send(res, 403, { error: "Local development origin required." });
    if (origin) { res.setHeader("access-control-allow-origin", origin); res.setHeader("vary", "Origin"); }
    const url = new URL(req.url ?? "/", `http://${host}`);
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { service: "artificial-office-local-runner", loopback: true, authenticated: signedIn, executionEnabled: true, writeAccess: false, workspace: path.basename(workspace) });
    if (!origin || !isAllowedOrigin(origin)) return send(res, 403, { error: "An explicit localhost development origin is required." });
    if (req.method === "GET" && url.pathname === "/api/models") return send(res, 200, { models: await localModels(env) });
    if (!safeEqual((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""), token)) return send(res, 401, { error: "Pair with the local runner first." });
    if (url.pathname.startsWith("/api/hub")) {
      try {
        const registry=await getHub();
        if(req.method === "GET" && url.pathname === "/api/hub")return send(res,200,{projects:registry.list(),active:office});
        if(req.method === "POST" && url.pathname === "/api/hub/pick")return send(res,200,{folder:await pickProjectFolder()});
        if(req.method === "POST" && url.pathname === "/api/hub/add"){const body=await readBody(req);return send(res,200,{office:await registry.add(body.folder,body.newName)});}
        if(req.method === "POST" && url.pathname === "/api/hub/enter"){
          if(chat.state === "Running" || chat.workerChildren.size || isProjectActive(project.current) || task.current && ["Queued","Running"].includes(task.current.state))return send(res,409,{error:"Finish or stop the current work before entering another office."});
          const body=await readBody(req),next=registry.list().find(item=>item.id===body.id);if(!next)return send(res,404,{error:"Project is not registered."});
          await registry.saveChat(office.id,chat);officeContexts.set(office.id,{chat,task,project});
          workspace=await realpath(next.folder); office=next;
          const stored=officeContexts.get(office.id);
          if(stored){chat=stored.chat;task=stored.task;project=stored.project;}
          else {const saved=await registry.readChat(office.id);chat={state:"Idle",threadId:saved?.threadId??null,messages:saved?.messages??[],child:null,error:"",model:saved?.model??"",timer:null,team:[],workerEvents:[],workers:{},workerDetails:{},workerChildren:new Set(),turn:""};task={current:null};project={current:null,team:null};}
          return send(res,200,{office});
        }
        return send(res,404,{error:"Unknown project hub action."});
      } catch(error){return send(res,400,{error:sanitizeText(error.message)});}
    }
    if (req.method === "POST" && url.pathname === "/api/chat/delegate") {
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid delegation." }); }
      if (chat.state !== "Running" || body.turn !== chat.turn) return send(res, 409, { error: "Chat turn is no longer active." });
      const agent = chat.team.find(item => item.id === body.agentId && item.roleId !== "project-manager");
      if (!agent || typeof body.task !== "string" || !body.task.trim() || body.task.length > 4000) return send(res, 400, { error: "Choose a registered worker and a task of 1-4000 characters." });
      if (chat.workerChildren.size) return send(res, 409, { error: "Wait for the current worker before delegating more workspace changes." });
      if (body.conferenceWith !== undefined && (!Array.isArray(body.conferenceWith) || body.conferenceWith.length > 5 || body.conferenceWith.some(id => !chat.team.some(member => member.id === id)))) return send(res, 400, { error: "Conference participants must be registered team members." });
      const turn = chat.turn;
      const emit = (type, speech) => { chat.workerEvents.push({ id: `${turn}:${chat.workerEvents.length}`, type, agentId: agent.id, speech }); };
      const args = [entry, "exec", "--json", "--ephemeral", "--skip-git-repo-check", "--sandbox", agent.roleId === "software-engineer" || agent.roleId === "ui-ux-designer" || agent.roleId === "ai-engineer" ? "workspace-write" : "read-only", "--config", 'approval_policy="never"', "--config", "mcp_servers={}", ...(chat.model ? ["--model", chat.model] : []), "-C", workspace, `You are ${agent.name}, the ${agent.roleId} worker in Artificial Office. Complete the delegated task in this workspace and report actual changes and verification. No Git mutations, delegation, or unrelated changes. Owner request: ${chat.messages.at(-1)?.text}\nDelegated task: ${body.task}`];
      let worker; try { worker = spawnProcess(process.execPath, args, { cwd: workspace, shell: false, windowsHide: true, detached: process.platform !== "win32", env, stdio: ["ignore", "pipe", "pipe"] }); } catch (error) { return send(res, 503, { error: sanitizeText(error.message) }); }
      const participants = body.conference === true ? chat.team.filter(item => item.id === agent.id || item.roleId === "project-manager" || body.conferenceWith?.includes(item.id)) : [];
      const conferenceEvent = (type) => { for (const [index, member] of participants.entries()) chat.workerEvents.push({ id: `${turn}:${chat.workerEvents.length}`, type, agentId: member.id, seatIndex: index, speech: type === "MeetingStarted" ? "Discussing the task in the conference room." : "Returning to my desk." }); };
      conferenceEvent("MeetingStarted");
      chat.workerChildren.add(worker); chat.workers[agent.id] = "Running"; chat.workerDetails[agent.id] = { task: body.task, startedAt: new Date().toISOString(), finishedAt: null }; emit("TaskStarted", "Working on the delegated task.");
      let buffer = "", answer = "", completed = false, failure = "", timedOut = false;
      const timer = setTimeout(() => { timedOut = true; stopProcess(worker); }, 5 * 60 * 1000);
      worker.stdout.on("data", chunk => { buffer += chunk; const lines = buffer.split("\n"); buffer = lines.pop(); for (const line of lines) { try { const event = JSON.parse(line); if (event.type === "item.completed" && event.item?.type === "agent_message") answer = event.item.text; if (event.type === "turn.completed") completed = true; if (event.type === "turn.failed") failure = event.error?.message || "Worker failed."; } catch {} } });
      worker.on("error", error => { failure = error.message; });
      worker.on("close", code => { clearTimeout(timer); chat.workerChildren.delete(worker); const ok = code === 0 && completed && !failure && !timedOut && chat.state === "Running" && turn === chat.turn; const state = ok ? "Completed" : "Failed"; if (turn === chat.turn) { chat.workers[agent.id] = state; chat.workerDetails[agent.id].finishedAt = new Date().toISOString(); emit(ok ? "TaskCompleted" : "TaskFailed", ok ? "Task completed; reporting to Rudeus." : "Task could not be completed."); } conferenceEvent("MeetingEnded"); send(res, 200, { agent: agent.name, state, report: sanitizeText(answer || failure || (timedOut ? "Worker timed out." : "Worker stopped without completing.")) }); });
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/chat") return send(res, 200, { chat: publicChat(chat) });
    if (req.method === "POST" && url.pathname === "/api/chat/cancel") {
      if (chat.state !== "Running") return send(res, 409, { error: "No chat turn is running." });
      chat.state = "Cancelled"; clearTimeout(chat.timer); stopProcess(chat.child); for (const worker of chat.workerChildren) stopProcess(worker);
      chat.messages.push({ role: "assistant", text: "I stopped that request.", at: new Date().toISOString() });
      return send(res, 200, { chat: publicChat(chat) });
    }
    if (req.method === "POST" && url.pathname === "/api/chat") {
      if (!signedIn) return send(res, 503, { error: "Codex CLI is not signed in." });
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid message." }); }
      if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 4000) return send(res, 400, { error: "Message must contain 1-4000 characters." });
      if (body.model !== undefined && (typeof body.model !== "string" || body.model && !(await localModels(env)).some((item) => item.id === body.model))) return send(res, 400, { error: "Select an available Codex model." });
      if (chat.state === "Running" || isProjectActive(project.current) || task.current && ["Queued", "Running"].includes(task.current.state)) return send(res, 409, { error: "The office is already working on a request." });
      const team = body.team ?? [];
      if (!Array.isArray(team) || team.length > 6 || team.some(agent => validateAgentIdentity({ agentId: agent.id, agentName: agent.name, role: agent.roleId, workstationId: agent.workstationId })) || new Set(team.map(a => a.id)).size !== team.length) return send(res, 400, { error: "Invalid registered team." });
      chat.team = team; chat.turn = randomBytes(16).toString("hex"); chat.workerEvents = []; chat.workers = {}; chat.workerDetails = {};
      const message = body.message.trim(), model = body.model || chat.model || "";
      const gitInstructions = "Use the repository_git MCP tool for Git operations; shell Git writes are sandboxed. Execute mutations only when the owner explicitly asks. Inspect status and branches, stage only intended files, verify commit hashes and pushed refs. For merge requests with local changes, use merge-worktree with branch=target and message=source branch. This preserves the user's current worktree. Report conflicts or push failures accurately. Never claim success unless verified.\n\n";
      const gitConfig = `mcp_servers={office_git={tool_timeout_sec=600,default_tools_approval_mode="approve",command=${JSON.stringify(process.execPath)},args=[${JSON.stringify(path.join(here, "git-tool.mjs"))},${JSON.stringify(workspace)}],env={OFFICE_WORKER_URL=${JSON.stringify(`http://127.0.0.1:${activePort}/api/chat/delegate`)},OFFICE_WORKER_TOKEN=${JSON.stringify(token)},OFFICE_WORKER_TURN=${JSON.stringify(chat.turn)}}}}`;
      const delegation = `Your registered workers: ${JSON.stringify(team.filter(a => a.roleId !== "project-manager"))}. Delegate suitable implementation, design, review, or test tasks using delegate_worker, then use their actual reports. Decide autonomously when discussion would help, and set conference=true and conferenceWith to the IDs of all workers whose input is relevant. Gather the full relevant group together rather than scheduling a separate two-person meeting for each worker. Pass findings between actual worker calls. Share prior worker findings and concrete questions with the next worker. The owner does not conduct meetings. Worker tool calls wait for completion. Work sequentially in this shared workspace; do not edit files while a worker runs. Handle ordinary conversation directly. Never invent workers or claim delegation without tool results.\n`;
      const instructions = delegation + gitInstructions + (chat.threadId ? message : `You are ${team.find(agent=>agent.roleId === "project-manager")?.name ?? "Rudeus"}, the visible Project Manager in Artificial Office. You are the owner's ongoing local workspace assistant. Talk naturally and carry out explicit requests in this approved workspace. When asked to create or edit files, make the changes and verify them. Explain what you actually did and any limits. Other specialist roles may be used only when available; never claim a handoff that did not occur. Stay within the workspace, do not access secrets or unrelated files, and do not delete files unless the owner explicitly requests it.\n\nOwner: ${message}`);
      const args = chat.threadId
        ? [entry, "exec", "resume", "--json", "--config", 'approval_policy="never"', "--config", 'web_search="disabled"', "--config", gitConfig, ...(model ? ["--model", model] : []), chat.threadId, instructions]
        : [entry, "exec", "--json", "--sandbox", "workspace-write", "--config", 'approval_policy="never"', "--config", 'web_search="disabled"', "--config", gitConfig, ...(model ? ["--model", model] : []), "--skip-git-repo-check", "-C", workspace, instructions];
      let child; try { child = spawnProcess(process.execPath, args, { cwd: workspace, shell: false, windowsHide: true, detached: process.platform !== "win32", env, stdio: ["ignore", "pipe", "pipe"] }); }
      catch (error) { return send(res, 503, { error: sanitizeText(error.message) }); }
      chat.messages.push({ role: "user", text: message, at: new Date().toISOString() });
      chat.state = "Running"; chat.error = ""; chat.child = child; chat.model = model;
      let buffer = "", answer = "", completed = false;
      const consume = (chunk) => {
        buffer += chunk.toString();
        for (;;) { const newline = buffer.indexOf("\n"); if (newline < 0) break; const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
          let event; try { event = JSON.parse(line); } catch { continue; }
          if (event.type === "thread.started" && typeof event.thread_id === "string") chat.threadId = event.thread_id;
          if (event.type === "item.completed" && event.item?.type === "agent_message" && typeof event.item.text === "string") answer = event.item.text;
          if (event.type === "turn.completed") completed = true;
          if (event.type === "turn.failed") chat.error = sanitizeText(event.error?.message || "Codex turn failed.");
        }
      };
      child.stdout.on("data", consume);
      child.stderr.on("data", (chunk) => { chat.error = sanitizeText((chat.error + chunk.toString()).slice(-2000)); });
      chat.timer = setTimeout(() => { if (chat.state === "Running") { chat.state = "Failed"; chat.error = "The request timed out."; stopProcess(child); for (const worker of chat.workerChildren) stopProcess(worker); } }, 10 * 60 * 1000);
      child.on("error", (error) => { if (chat.child !== child) return; chat.state = "Failed"; chat.error = sanitizeText(error.message); });
      child.on("close", (code) => { if (chat.child !== child) return; clearTimeout(chat.timer); chat.child = null; if (chat.state === "Cancelled") return; if (chat.state !== "Failed") chat.state = code === 0 && completed ? "Idle" : "Failed"; if (chat.state === "Idle") chat.error = ""; chat.messages.push({ role: "assistant", text: sanitizeText(answer || chat.error || "I could not complete that request."), at: new Date().toISOString() }); if(hub && office) void hub.saveChat(office.id,chat).catch(error=>console.error("Could not save office conversation",error.message)); });
      return send(res, 202, { chat: publicChat(chat) });
    }
    if (req.method === "GET" && url.pathname === "/api/status") return send(res, 200, { state: task.current?.state ?? (signedIn ? "Idle" : "Disconnected"), authenticated: signedIn, enabledRoles: SUPPORTED_AGENT_ROLES, writeAccess: false, workspace: path.basename(workspace) });
    if (req.method === "GET" && url.pathname === "/api/tasks/current") return send(res, 200, { task: task.current ? publicTask(task.current) : null });
    if (req.method === "GET" && url.pathname === "/api/projects/current") return send(res, 200, { project: project.current ? publicProject(project.current) : null });
    if (req.method === "POST" && url.pathname === "/api/projects") {
      if (chat.state === "Running") return send(res, 409, { error: "The Project Manager is already working on a chat request." });
      if (!signedIn) return send(res, 503, { error: "Codex CLI is not signed in. Use the existing local Codex login." });
      let body;
      try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid JSON request." }); }
      if (body.model !== undefined && (typeof body.model !== "string" || body.model.length > 80 || body.model && !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(body.model))) return send(res, 400, { error: "Invalid Codex model ID." });
      if (body.model && !(await localModels(env)).some((model) => model.id === body.model)) return send(res, 400, { error: "Select an available Codex model." });
      if (isProjectActive(project.current) || task.current && ["Queued", "Running"].includes(task.current.state)) return send(res, 409, { error: "The runner allows one active task. Another agent or project is currently executing." });
      const teamError = validateTeam(body.team);
      if (teamError) return send(res, 400, { error: teamError });
      const identityProblem = body.team.find((agent) => validateAgentIdentity({ agentId: agent.id, agentName: agent.name, role: agent.roleId, workstationId: agent.workstationId }));
      if (identityProblem) return send(res, 400, { error: "Project team contains an invalid agent identity." });
      try { await canonicalWorkspace(workspace, body.workspace ?? workspace); } catch { return send(res, 403, { error: "Workspace is fixed to the approved project." }); }
      try {
        const record = createProject(body.objective, body.team, randomBytes(16).toString("hex"));
        record.model = body.model || "";
        project.current = record; project.team = body.team.map((agent) => ({ ...agent }));
        const manager = project.team.find((agent) => agent.roleId === "project-manager");
        appendProjectEvent(record, "OwnerInteraction", { agentId: manager.id, behavior: "Talking", speech: "Objective received." });
        appendProjectEvent(record, "ProjectObjectiveReceived", { agentId: manager.id, behavior: "ReturningToDesk" });
        void runProject(record, project.team).catch((error) => { if (isProjectActive(record)) stopProject(record, "Failed", null, { error: sanitizeText(error.message) }); });
        return send(res, 202, { project: publicProject(record) });
      } catch (error) { return send(res, 400, { error: sanitizeText(error.message) }); }
    }
    const projectResolve = url.pathname.match(/^\/api\/projects\/([a-f0-9]{32})\/resolve$/);
    if (req.method === "POST" && projectResolve) {
      const current = project.current;
      if (!current || current.id !== projectResolve[1]) return send(res, 404, { error: "Project not found." });
      if (current.state !== "AwaitingOwnerDecision" || !current.currentIncidentId) return send(res, 409, { error: "This project is not awaiting an owner decision." });
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid owner decision." }); }
      if (body.action === "cancel") {
        for (const waiter of current.handoffWaiters.values()) finishHandoff(current, waiter, false, "project-cancelled");
        stopProject(current, "Cancelled"); appendProjectEvent(current, "ProjectCancelled", { stage: current.currentStage, agentIds: current.assignedAgentIds });
        return send(res, 200, { project: publicProject(current) });
      }
      if (body.action !== "retry" && body.action !== "clarify") return send(res, 400, { error: "Choose clarification, authorized retry, or cancellation." });
      if (typeof body.instructions !== "string" || !body.instructions.trim() || body.instructions.trim().length > 1200) return send(res, 400, { error: "Provide a clarification of 1-1200 characters." });
      const incident = current.incidents.find((item) => item.id === current.currentIncidentId && item.resolutionStatus === "Open");
      const stageTask = incident && current.tasks.find((item) => item.id === incident.taskId);
      if (!incident || !stageTask || current.currentStage !== stageTask.stage) return send(res, 409, { error: "The incident no longer matches the active workflow stage." });
      if (stageTask.ownerRetryCount >= 1) return send(res, 409, { error: "The single owner-authorized retry for this stage has already been used." });
      if (validateTeam(project.team) || project.team.some((agent) => validateAgentIdentity({ agentId: agent.id, agentName: agent.name, role: agent.roleId, workstationId: agent.workstationId }))) return send(res, 409, { error: "Registered agent identities changed; review the team before resuming." });
      for (const dependencyId of stageTask.dependencies) if (current.tasks.find((item) => item.id === dependencyId)?.state !== "Completed") return send(res, 409, { error: "A required dependency is incomplete; this stage cannot be resumed." });
      if (["AuthenticationFailure", "UsageLimit"].includes(incident.category) && body.ownerConfirmedResolved !== true) return send(res, 409, { error: "Resolve the sign-in or usage condition first, then explicitly confirm it before retrying." });
      if (incident.category === "AuthenticationFailure") {
        signedIn = await readLoginStatus(entry, env);
        if (!signedIn) return send(res, 503, { error: "Codex still reports no active local sign-in. Resolve authentication before retrying." });
      }
      try { await canonicalWorkspace(workspace, workspace); } catch { return send(res, 403, { error: "Approved workspace validation failed; execution remains blocked." }); }
      stageTask.ownerRetryCount += 1; incident.resolutionStatus = "RetryAuthorized"; incident.ownerDecision = body.action; incident.ownerInstructions = sanitizeText(body.instructions.trim()); incident.ownerDecisionAt = new Date().toISOString();
      stageTask.state = "Queued"; stageTask.error = ""; current.currentIncidentId = null; current.ownerInteractionRequired = false; current.finalReport = "Owner instruction accepted. The affected stage is resuming; earlier completed stages are preserved.";
      transitionProject(current, "Resuming", { stage: stageTask.stage, incidentId: incident.id });
      appendProjectEvent(current, "OwnerDecisionReceived", { agentId: incident.agentId, managerAgentId: current.tasks[0].agentId, incidentId: incident.id, action: body.action, behavior: "ReturningToDesk" });
      void runProject(current, project.team, { retryStage: stageTask.stage, retryInstructions: incident.ownerInstructions }).catch((error) => { if (isProjectActive(current)) stopProject(current, "Failed", null, { error: sanitizeText(error.message) }); });
      return send(res, 202, { project: publicProject(current) });
    }
    const projectCancel = url.pathname.match(/^\/api\/projects\/([a-f0-9]{32})\/cancel$/);
    if (req.method === "POST" && projectCancel) {
      const current = project.current;
      if (!current || current.id !== projectCancel[1]) return send(res, 404, { error: "Project not found." });
      if (!isProjectActive(current)) return send(res, 409, { error: "Project is no longer active." });
      if (task.current?.projectId === current.id && transitionTask(task.current, "Cancelled")) {
        clearTimeout(task.current.timer);stopProcess(task.current.child);
        if(task.current.projectTask){task.current.projectTask.state="Cancelled";task.current.projectTask.error="Cancelled by owner.";}
        current.currentExecutionId=null;
        appendProjectEvent(current,"TaskCancelled",{taskId:task.current.projectTask?.id,agentId:task.current.agentId,behavior:"ReturningToDesk"});
      }
      for (const waiter of current.handoffWaiters.values()) finishHandoff(current, waiter, false, "project-cancelled");
      stopProject(current, "Cancelled");
      appendProjectEvent(current, "ProjectCancelled", { stage: current.currentStage, agentIds: current.assignedAgentIds });
      return send(res, 200, { project: publicProject(current) });
    }
    const projectEvents = url.pathname.match(/^\/api\/projects\/([a-f0-9]{32})\/events$/);
    if (req.method === "GET" && projectEvents) {
      const current = project.current;
      if (!current || current.id !== projectEvents[1]) return send(res, 404, { error: "Project not found." });
      const after = Math.max(0, Number(url.searchParams.get("after") ?? 0) || 0);
      return send(res, 200, { project: publicProject(current), events: current.events.slice(after), next: current.events.length });
    }
    const handoffAck = url.pathname.match(/^\/api\/projects\/([a-f0-9]{32})\/handoffs\/ack$/);
    if (req.method === "POST" && handoffAck) {
      const current = project.current;
      if (!current || current.id !== handoffAck[1]) return send(res, 404, { error: "Project not found." });
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid handoff acknowledgement." }); }
      const waiter = current.handoffWaiters.get(body.eventId);
      if (!waiter || waiter.settled || !waiter.participants.has(body.agentId)) return send(res, 409, { error: "Handoff is stale or the agent is not a participant." });
      if (body.outcome === "navigation-failed") finishHandoff(current, waiter, false, "navigation-failed");
      else if (body.outcome === "arrived") {
        waiter.acknowledgements.add(body.agentId);
        if (waiter.acknowledgements.size === waiter.participants.size) finishHandoff(current, waiter, true);
      } else return send(res, 400, { error: "Unsupported handoff outcome." });
      return send(res, 200, { accepted: true, complete: waiter.settled });
    }
    const ownerInteraction = url.pathname.match(/^\/api\/projects\/([a-f0-9]{32})\/owner-interaction$/);
    if (req.method === "POST" && ownerInteraction) {
      const current = project.current;
      if (!current || current.id !== ownerInteraction[1]) return send(res, 404, { error: "Project not found." });
      appendProjectEvent(current, "OwnerInteraction", { agentId: current.tasks[0].agentId, stage: current.currentStage, projectState: current.state, behavior: "Talking", speech: "Owner interaction received." });
      return send(res, 200, { project: publicProject(current) });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks") {
      if (chat.state === "Running") return send(res, 409, { error: "The Project Manager is already working on a chat request." });
      if (!signedIn) return send(res, 503, { error: "Codex CLI is not signed in. Use the existing local Codex login." });
      let body;
      try { body = await readBody(req); } catch { return send(res, 400, { error: "Invalid JSON request." }); }
      const validation = validatePrompt(body.prompt);
      if (validation) return send(res, 400, { error: validation });
      const identityError = validateAgentIdentity(body);
      if (identityError) return send(res, 400, { error: identityError });
      if (body.workspace !== undefined) {
        try { await canonicalWorkspace(workspace, body.workspace); } catch { return send(res, 403, { error: "Workspace is fixed to the approved project." }); }
      }
      if (isProjectActive(project.current)) return send(res, 409, { error: "The Project Manager team is executing or awaiting an owner decision. Resolve or cancel that project first." });
      if (task.current && ["Queued", "Running"].includes(task.current.state)) return send(res, 409, { error: "One execution is already active." });
      const current = { id: randomBytes(16).toString("hex"), agentId: body.agentId, agentName: body.agentName.trim(), role: body.role, workstationId: body.workstationId, state: "Queued", events: [], final: "", error: "", createdAt: new Date().toISOString(), child: null, stopProcess, timer: null, buffer: "" };
      task.current = current;
      let roleInstructions;
      const roleFile = ROLE_INSTRUCTION_FILES[body.role];
      try { roleInstructions = (await readFile(path.join(here, "roles", roleFile), "utf8")).trim(); }
      catch { transitionTask(current, "Failed"); current.error = `${body.role} role instructions are unavailable.`; return send(res, 500, { error: current.error, task: publicTask(current) }); }
      // Keep read-only explicit; avoid non-interactive approval prompts without expanding permissions.
      const taskInstructions = `Registered agent ID: ${current.agentId}\nAgent name: ${current.agentName}\nRole ID: ${current.role}\nAssigned workstation: ${current.workstationId}\n\n${roleInstructions}\n\nUser-submitted read-only task:\n${body.prompt}`;
      const args = [entry, "exec", "--json", "--sandbox", "read-only", "--config", 'approval_policy="never"', "--config", 'web_search="disabled"', "--config", "mcp_servers={}", "--ephemeral", "-C", workspace, taskInstructions];
      let child;
      try { child = spawnProcess(process.execPath, args, { cwd: workspace, shell: false, windowsHide: true, detached: process.platform !== "win32", env, stdio: ["ignore", "pipe", "pipe"] }); }
      catch (error) { transitionTask(current, "Failed"); current.error = sanitizeText(error.message); return send(res, 503, { error: current.error, task: publicTask(current) }); }
      current.child = child;
      current.timer = setTimeout(() => { if (transitionTask(current, "Failed")) { current.error = "Execution timed out."; stopProcessTree(child); } }, 5 * 60 * 1000);
      current.events.push({ type: "runner.started", timestamp: new Date().toISOString() });
      child.stdout.on("data", (chunk) => consumeLines(current, chunk));
      child.stderr.on("data", (chunk) => {
        const detail = sanitizeText(chunk.toString());
        if (/configured to ask a human for approval|immediately rejects approval requests|approval request failed/i.test(detail)) { current.policyBlocked = true; current.error = detail.slice(-4000); }
        else if (/error|failed|denied|blocked by policy/i.test(detail)) current.error = sanitizeText((current.error + detail).slice(-4000));
      });
      child.on("error", (error) => { current.error = sanitizeText(error.message); transitionTask(current, "Failed"); clearTimeout(current.timer); append(current, { type: "runner.error", message: current.error }); });
      child.on("close", (code) => {
        clearTimeout(current.timer);
        flushLines(current);
        if (current.state === "Cancelled" || current.state === "Failed") return;
        if (current.policyBlocked) {
          current.state = "Blocked";
          current.error ||= "Codex could not access a required file because the local execution policy blocked the read. Check the installed Codex sandbox configuration and local host policy; the runner did not request broader access.";
        } else if (current.fileReadRefused) {
          transitionTask(current, "Failed");
          current.error ||= "Codex returned without reading the requested files. Confirm its read-only command tools are available and retry.";
        } else if (code === 0 && current.turnCompleted) transitionTask(current, "Completed");
        else { transitionTask(current, "Failed"); if (!current.error) current.error = code === 0 ? "Codex exited without a successful turn.completed event." : `Codex exited with code ${code}.`; }
        append(current, { type: "runner.finished", exitCode: code, state: current.state });
      });
      return send(res, 202, { task: publicTask(current) });
    }
    const cancelMatch = url.pathname.match(/^\/api\/tasks\/([a-f0-9]{32})\/cancel$/);
    if (req.method === "POST" && cancelMatch) {
      const current = task.current;
      if (!current || current.id !== cancelMatch[1]) return send(res, 404, { error: "Task not found." });
      if (!transitionTask(current, "Cancelled")) return send(res, 409, { error: "Task is no longer running." });
      clearTimeout(current.timer);
      stopProcess(current.child);
      append(current, { type: "runner.cancelled", timestamp: new Date().toISOString() });
      return send(res, 200, { task: publicTask(current) });
    }
    const eventsMatch = url.pathname.match(/^\/api\/tasks\/([a-f0-9]{32})\/events$/);
    if (req.method === "GET" && eventsMatch) {
      const current = task.current;
      if (!current || current.id !== eventsMatch[1]) return send(res, 404, { error: "Task not found." });
      const after = Math.max(0, Number(url.searchParams.get("after") ?? 0) || 0);
      return send(res, 200, { task: publicTask(current), events: current.events.slice(after), next: current.events.length });
    }
    return send(res, 404, { error: "Not found." });
  });
  return { server, token, workspace, listen: () => new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", () => resolve(server.address())); }) };
}

function append(task, event) { if (task.projectRecord && task.projectRecord.currentExecutionId !== task.id) return; task.events.push(event); if (task.events.length > 400) task.events.shift(); if (task.projectRecord) { const info = { taskId: task.id, executionId: task.id, eventType: event.type, itemType: event.item?.type }; appendProjectEvent(task.projectRecord, "ExecutionEvent", info); task.projectTask?.events.push({ id: `${task.id}:${task.events.length}`, type: event.type, ...info }); if (task.projectTask?.events.length > 100) task.projectTask.events.shift(); } }
function publicTask(task) { return { id: task.id, ...(task.projectId ? { projectId: task.projectId } : {}), agentId: task.agentId, agentName: task.agentName, role: task.role, workstationId: task.workstationId, state: task.state, events: task.events.length, final: sanitizeText(task.final), error: sanitizeText(task.error), createdAt: task.createdAt }; }
function publicChat(chat) { return { state: chat.state, messages: chat.messages.slice(-80), error: chat.state === "Failed" ? sanitizeText(chat.error) : "", model: chat.model, workerEvents: chat.workerEvents, workers: chat.workers, workerDetails: chat.workerDetails }; }
function publicProject(project) {
  return { id: project.id, objective: sanitizeText(project.objective), assignedAgentIds: project.assignedAgentIds, currentStage: project.currentStage, state: project.state, plan: project.plan ? { mode: project.plan.mode, summary: sanitizeText(project.plan.summary), assignments: project.plan.assignments.map(({ roleId, agentId, reason, dependsOn }) => ({ roleId, agentId, reason: sanitizeText(reason), dependsOn })) } : null, currentIncidentId: project.currentIncidentId ?? null, ownerInteractionRequired: !!project.ownerInteractionRequired, tasks: project.tasks.map(({ id, stage, roleId, agentId, state, dependencies, reason, deliverable, error, events, attempts, ownerRetryCount, attemptHistory }) => ({ id, stage, roleId, agentId, state, dependencies, reason: sanitizeText(reason ?? ""), deliverable: sanitizeText(deliverable), error: sanitizeText(error ?? ""), events, attempts, ownerRetryCount, attemptHistory: attemptHistory.map(({ attempt, state: outcome, error: taskError, completedAt }) => ({ attempt, state: outcome, error: sanitizeText(taskError), completedAt })) })), deliverables: project.deliverables.map(({ taskId, roleId, agentId, content }) => ({ taskId, roleId, agentId, content: sanitizeText(content) })), incidents: project.incidents.map(({ id, projectId, agentId, roleId, taskId, stage, category, severity, evidence, explanation, recommendedAction, timestamp, resolutionStatus, attempt, ownerDecision, ownerDecisionAt, resolvedAt }) => ({ id, projectId, agentId, roleId, taskId, stage, category, severity, evidence: sanitizeText(evidence), explanation: sanitizeText(explanation), recommendedAction: sanitizeText(recommendedAction), timestamp, resolutionStatus, attempt, ownerDecision, ownerDecisionAt, resolvedAt })), events: project.events.length, finalReport: sanitizeText(project.finalReport), createdAt: project.createdAt, completedAt: project.completedAt };
}
function consumeLines(task, chunk) {
  task.buffer = (task.buffer ?? "") + chunk.toString();
  if (task.buffer.length > 1_000_000) { task.buffer = ""; task.error = "Codex emitted an oversized event line."; transitionTask(task, "Failed"); stopProcessTree(task.child); return; }
  let index;
  while ((index = task.buffer.indexOf("\n")) >= 0) { const line = task.buffer.slice(0, index).trim(); task.buffer = task.buffer.slice(index + 1); if (line) handleLine(task, line); }
}
function flushLines(task) { if (task.buffer?.trim()) handleLine(task, task.buffer.trim()); task.buffer = ""; }
function handleLine(task, line) {
  if (task.projectRecord && task.projectRecord.currentExecutionId !== task.id) return;
  const event = parseJsonLine(line); if (!event) return;
const serializedEvent = JSON.stringify(event);
  if (event.item?.type === "mcp_tool_call" || event.item?.type === "web_search" || event.item?.type === "browser_use") {
    task.policyBlocked = true;
    task.error = "Runner policy rejected an external MCP, search, or browser tool event.";
    transitionTask(task, "Blocked");
    task.stopProcess(task.child);
  }
  if (/CreateProcess[^\n]{0,160}blocked by policy|approval request failed|permission denied|access denied|sandbox[^\n]{0,120}(?:denied|blocked|failed)/i.test(serializedEvent)) {
    task.policyBlocked = true;
    task.error = sanitizeText(serializedEvent).slice(-4000);
    transitionTask(task, "Blocked");
    task.stopProcess(task.child);
  }
  if (event.type === "turn.started") transitionTask(task, "Running");
  if (event.type === "turn.completed") task.turnCompleted = event.status === undefined || event.status === "completed";
  if (event.type === "turn.failed" || event.type === "error") {
    const message = sanitizeText(event.message ?? event.error?.message ?? event.error?.error_message ?? "Codex reported an execution error.");
    const serialized = JSON.stringify(event);
    if (/blocked by policy|approval request failed|permission denied|access denied|sandbox.*(?:denied|blocked|failed)|createprocess.*blocked/i.test(message) || /blocked by policy|approval request failed|permission denied|access denied|sandbox.*(?:denied|blocked|failed)|createprocess.*blocked/i.test(serialized)) {
      task.policyBlocked = true;
      task.error = message;
    } else { transitionTask(task, "Failed"); task.error = message; }
  }
  if (event.type === "item.completed" && event.item?.type === "agent_message" && typeof event.item.text === "string") {
    task.final = sanitizeText(event.item.text);
    if (/(?:can(?:not|'t)|unable to|don't have|no)\s+(?:read|access|inspect)|no file[- ]reading (?:tool|path)|filesystem access is read-only/i.test(event.item.text)) task.fileReadRefused = true;
  }
  append(task, event);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const runner = await createRunner({ port: Number(process.env.ARTIFICIAL_OFFICE_RUNNER_PORT ?? DEFAULT_PORT) });
  const address = await runner.listen();
  const pairingPath = localPairingPath(runner.workspace);
  await writeFile(pairingPath, JSON.stringify({ token: runner.token, port: address.port, pid: process.pid }), { mode: 0o600 });
  process.once("exit", () => { try { unlinkSync(pairingPath); } catch {} });
  console.log(`Artificial Office local runner listening at http://127.0.0.1:${address.port}`);
  console.log(`Pairing token (keep local): ${runner.token}`);
  console.log(`Approved workspace: ${runner.workspace}`);
  console.log("Project Manager chat can write within the workspace; legacy specialist tasks are read-only. One task runs at a time; no API keys are passed to Codex.");
}
