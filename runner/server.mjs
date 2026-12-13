import { spawn } from "node:child_process";
import { createServer as httpServer } from "node:http";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { realpath, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalWorkspace, isAllowedOrigin, isLoopback, parseJsonLine, safeEqual, sanitizeText, SUPPORTED_AGENT_ROLES, transitionTask, validateAgentIdentity, validatePrompt } from "./core.mjs";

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

export async function createRunner({ port = DEFAULT_PORT, token = randomBytes(32).toString("hex"), projectRoot = PROJECT_ROOT, entry = resolveCodexEntry(), env = safeChildEnv(), login = null, spawnProcess = spawn, stopProcess = stopProcessTree } = {}) {
  const workspace = await canonicalWorkspace(PROJECT_ROOT, projectRoot);
  const signedIn = login ?? await readLoginStatus(entry, env);
  const task = { current: null };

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
    if (!safeEqual((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""), token)) return send(res, 401, { error: "Pair with the local runner first." });
    if (req.method === "GET" && url.pathname === "/api/status") return send(res, 200, { state: task.current?.state ?? (signedIn ? "Idle" : "Disconnected"), authenticated: signedIn, enabledRoles: SUPPORTED_AGENT_ROLES, writeAccess: false, workspace: path.basename(workspace) });
    if (req.method === "GET" && url.pathname === "/api/tasks/current") return send(res, 200, { task: task.current ? publicTask(task.current) : null });
    if (req.method === "POST" && url.pathname === "/api/tasks") {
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

function append(task, event) { task.events.push(event); if (task.events.length > 400) task.events.shift(); }
function publicTask(task) { return { id: task.id, agentId: task.agentId, agentName: task.agentName, role: task.role, workstationId: task.workstationId, state: task.state, events: task.events.length, final: sanitizeText(task.final), error: sanitizeText(task.error), createdAt: task.createdAt }; }
function consumeLines(task, chunk) {
  task.buffer = (task.buffer ?? "") + chunk.toString();
  if (task.buffer.length > 1_000_000) { task.buffer = ""; task.error = "Codex emitted an oversized event line."; transitionTask(task, "Failed"); stopProcessTree(task.child); return; }
  let index;
  while ((index = task.buffer.indexOf("\n")) >= 0) { const line = task.buffer.slice(0, index).trim(); task.buffer = task.buffer.slice(index + 1); if (line) handleLine(task, line); }
}
function flushLines(task) { if (task.buffer?.trim()) handleLine(task, task.buffer.trim()); task.buffer = ""; }
function handleLine(task, line) {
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
  console.log(`Artificial Office local runner listening at http://127.0.0.1:${address.port}`);
  console.log(`Pairing token (keep local): ${runner.token}`);
  console.log(`Approved workspace: ${runner.workspace}`);
  console.log("Execution is read-only; one task at a time; no API keys are passed to Codex.");
}
