"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, ProjectRecord, RunnerTask } from "@/lib/agents/execution-types";

const RUNNER = "http://127.0.0.1:4179";
const ACTIVE_PROJECT_STATES = ["Queued", "Planning", "Running", "Handoff", "Paused", "ReportingIncident", "AwaitingOwnerDecision", "Resuming", "Blocked"];
export type OfficeChat = { state: "Idle" | "Running" | "Failed" | "Cancelled"; messages: { role: "user" | "assistant"; text: string; at: string }[]; error: string; model: string; workerEvents?: ExecutionEvent[]; workers?: Record<string, ExecutionState>; workerDetails?: Record<string, {task: string; startedAt: string; finishedAt: string | null}> };
async function jsonRequest(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(token ? `${RUNNER}${path}` : `/api/local-runner${path}`, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  const body = await response.json().catch(() => ({ error: "Runner returned invalid data." }));
  if (!response.ok) {
    const error = new Error(typeof body.error === "string" ? body.error : `Runner request failed (${response.status}).`) as Error & { status?: number; body?: typeof body };
    error.status = response.status; error.body = body; throw error;
  }
  return body;
}

export function useCodexRunner(onState: (agentId: string, state: ExecutionState) => void) {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState<ExecutionState>("Disconnected");
  const [workspace, setWorkspace] = useState("");
  const [models, setModels] = useState<{id:string;name:string}[]>([]);
  const [chat, setChat] = useState<OfficeChat>({ state: "Idle", messages: [], error: "", model: "" });
  useEffect(() => {
    let active = true;
    const load = () => { void fetch("/api/local-models", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((body) => {
      if (active && Array.isArray(body?.models)) setModels(body.models);
    }).catch(() => {}); };
    load();
    const timer = window.setInterval(load, 10000);
    window.addEventListener("focus", load);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", load); };
  }, []);
  const [task, setTask] = useState<RunnerTask | null>(null);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const projectRef = useRef<ProjectRecord | null>(null);
  const projectRevision = useRef("");
  const [projectEvents, setProjectEvents] = useState<ExecutionEvent[]>([]);
  const [taskOwnerId, setTaskOwnerId] = useState("");
  const [events, setEvents] = useState<ExecutionEvent[]>([]);
  const [error, setError] = useState("");
  const offset = useRef(0);
  const projectOffset = useRef(0);
  const selectedAgent = useRef("");
  const taskOwner = useRef("");
  const activeToken = useRef("");
  const autoConnectEnabled = useRef(true);
  useEffect(() => { projectRef.current = project; }, [project]);
  const updateState = useCallback((next: ExecutionState) => {
    setState(next);
    const owner = taskOwner.current || selectedAgent.current;
    if (owner) onState(owner, next);
  }, [onState]);
  const connect = useCallback(async () => {
    autoConnectEnabled.current = true;
    setError("");
    try {
      if (token.trim()) { const health = await fetch(`${RUNNER}/health`); if (!health.ok) throw new Error("Local runner is unavailable."); }
      const result = await jsonRequest("/api/status", token.trim());
      if (!result.authenticated) throw new Error("Runner is reachable, but the local Codex CLI is not signed in.");
      activeToken.current = token.trim();
      setConnected(true);
      setWorkspace(result.workspace ?? "");
      taskOwner.current = selectedAgent.current;
      updateState(result.state as ExecutionState);
      const current = await jsonRequest("/api/tasks/current", activeToken.current);
      if (current.task) {
        setTask(current.task);
        taskOwner.current = current.task.agentId ?? selectedAgent.current;
        setTaskOwnerId(taskOwner.current);
        updateState(current.task.state as ExecutionState);
      }
      const currentProject = await jsonRequest("/api/projects/current", activeToken.current);
      if (currentProject.project) { setProject(currentProject.project); setProjectEvents([]); projectOffset.current = 0; }
      else if (project) { setProject(null); setProjectEvents([]); setError("The local runner has no saved project state. A runner restart may have cleared the prior workflow; verify status before resubmitting."); }
      const currentChat = await jsonRequest("/api/chat", activeToken.current);
      setChat(currentChat.chat);
    } catch (cause) {
      activeToken.current = "";
      setConnected(false);
      updateState("Disconnected");
      for(const id of projectRef.current?.assignedAgentIds??[])onState(id,"Disconnected");
      setError(cause instanceof Error ? cause.message : "Could not connect to local runner.");
    }
  }, [token, updateState, project, onState]);
  useEffect(() => {
    if (connected || !autoConnectEnabled.current) return;
    void connect();
    const timer = window.setInterval(() => { if (autoConnectEnabled.current) void connect(); }, 5000);
    return () => window.clearInterval(timer);
  }, [connected, connect]);
  const disconnect = useCallback(() => {
    if (task && ["Queued", "Running"].includes(task.state)) return;
    activeToken.current = "";
    autoConnectEnabled.current = false;
    setConnected(false);
    setToken("");
    updateState("Disconnected");
    setError("");
  }, [task, updateState]);
  const sendChat = useCallback(async (message: string, model: string, team: readonly AgentRecord[] = []) => {
    setError("");
    try { const result = await jsonRequest("/api/chat", activeToken.current, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, model, team }) }); setChat(result.chat); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send message."); return false; }
  }, []);
  const cancelChat = useCallback(async () => {
    try { const result = await jsonRequest("/api/chat/cancel", activeToken.current, { method: "POST" }); setChat(result.chat); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not stop request."); }
  }, []);
  useEffect(() => {
    if (!connected || chat.state !== "Running") return;
    let active = true;
    const poll = async () => { try { const result = await jsonRequest("/api/chat", activeToken.current); if (active) setChat(result.chat); } catch { if (active) setError("Chat connection was interrupted."); } };
    const timer = window.setInterval(() => void poll(), 700);
    return () => { active = false; window.clearInterval(timer); };
  }, [connected, chat.state]);
  const run = useCallback(async (prompt: string, agent: Pick<AgentRecord, "id" | "name" | "roleId" | "workstationId">) => {
    selectedAgent.current = agent.id;
    taskOwner.current = agent.id;
    setError(""); setEvents([]); offset.current = 0;
    try {
      const result = await jsonRequest("/api/tasks", activeToken.current, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: agent.roleId, prompt, agentId: agent.id, agentName: agent.name, workstationId: agent.workstationId }) });
      setTask(result.task);
      taskOwner.current = result.task.agentId ?? selectedAgent.current;
      setTaskOwnerId(taskOwner.current);
      updateState(result.task.state as ExecutionState);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start Codex task.");
      if (cause && typeof cause === "object" && "body" in cause) {
        const failed = (cause as { body?: { task?: RunnerTask } }).body?.task;
        if (failed) { setTask(failed); taskOwner.current = failed.agentId; setTaskOwnerId(failed.agentId); updateState(failed.state); }
      }
    }
  }, [updateState]);
  const cancel = useCallback(async () => {
    if (!task) return;
    try {
      const result = await jsonRequest(`/api/tasks/${task.id}/cancel`, activeToken.current, { method: "POST" });
      setTask(result.task); updateState(result.task.state as ExecutionState);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not cancel Codex task."); }
  }, [task, updateState]);
  const startProject = useCallback(async (objective: string, team: readonly Pick<AgentRecord, "id" | "name" | "roleId" | "workstationId">[], model = "") => {
    setError(""); setProjectEvents([]); projectOffset.current = 0;
    try {
      const result = await jsonRequest("/api/projects", activeToken.current, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ objective, team, model }) });
      setProject(result.project);
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not start project."); return false; }
  }, []);
  const cancelProject = useCallback(async () => {
    if (!project) return;
    try {
      const result = await jsonRequest(`/api/projects/${project.id}/cancel`, activeToken.current, { method: "POST" });
      setProject(result.project);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not cancel project."); }
  }, [project]);
  const resolveProject = useCallback(async (action: "retry" | "clarify", instructions: string, ownerConfirmedResolved = false) => {
    if (!project) return false;
    setError("");
    try {
      const result = await jsonRequest(`/api/projects/${project.id}/resolve`, activeToken.current, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, instructions, ownerConfirmedResolved }) });
      setProject(result.project);
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Owner decision could not be applied."); return false; }
  }, [project]);
  const ownerInteraction = useCallback(async () => {
    if (!project || !activeToken.current) return;
    try { const result = await jsonRequest(`/api/projects/${project.id}/owner-interaction`, activeToken.current, { method: "POST" }); setProject(result.project); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record owner interaction."); }
  }, [project]);
  const acknowledgeHandoff = useCallback(async (projectId:string,eventId:string,agentId:string,outcome:"arrived"|"navigation-failed") => {
    if(!activeToken.current)return;
    try { await jsonRequest(`/api/projects/${projectId}/handoffs/ack`,activeToken.current,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventId,agentId,outcome})}); }
    catch (cause) { setError(cause instanceof Error?cause.message:"Handoff status could not be delivered to the local runner."); }
  },[]);
  const taskId = task?.id;
  const taskState = task?.state;
  useEffect(() => {
    if (!connected || !taskId || !["Queued", "Running"].includes(taskState ?? "")) return;
    let disposed = false;
    const poll = async () => {
      try {
        const result = await jsonRequest(`/api/tasks/${taskId}/events?after=${offset.current}`, activeToken.current);
        if (disposed) return;
        offset.current = result.next;
        setTask((current) => current && current.id===result.task.id && current.events===result.task.events && current.state===result.task.state && current.final===result.task.final && current.error===result.task.error ? current : result.task);
        if(result.events.length)setEvents((current) => [...current, ...result.events].slice(-120));
        updateState(result.task.state as ExecutionState);
        if (result.task.state === "Failed") setError(result.task.error || "Codex task failed.");
      } catch (cause) {
        if (!disposed) { setError(cause instanceof Error ? cause.message : "Runner disconnected."); setConnected(false); updateState("Disconnected"); }
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 650);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [connected, taskId, taskState, updateState]);
  const projectId = project?.id;
  const projectState = project?.state;
  useEffect(() => {
    if (!connected || !projectId) return;
    let disposed = false;
    const poll = async () => {
      try {
        const result = await jsonRequest(`/api/projects/${projectId}/events?after=${projectOffset.current}`, activeToken.current);
        if (disposed) return;
        projectOffset.current = result.next;
        const revision=`${result.project.id}:${result.project.events}`;
        const changed=projectRevision.current!==revision;
        if(changed){projectRevision.current=revision;setProject(result.project);}
        if(result.events.length)setProjectEvents((current) => [...current, ...result.events].slice(-300));
        if(!changed)return;
        const activeStage = result.project.tasks.find((item: ProjectRecord["tasks"][number]) => item.state === "Running");
        const agentStates = new Map<string, ExecutionState>();
        for (const item of result.project.tasks as ProjectRecord["tasks"]) {
          const next: ExecutionState = item.state === "Running" ? "Running" : item.state === "Queued" ? "Idle" : item.state;
          if (next === "Running" || !agentStates.has(item.agentId)) agentStates.set(item.agentId, next);
        }
        for (const [agentId, next] of agentStates) onState(agentId, next);
        if (activeStage) setState("Running");
        else if (["Completed", "Failed", "Blocked", "Cancelled"].includes(result.project.state)) setState(result.project.state as ExecutionState);
      } catch {
        if (!disposed) { setError("Project runner disconnected. Current execution status is unknown; continuing execution is not confirmed."); setConnected(false); updateState("Disconnected"); for(const id of projectRef.current?.assignedAgentIds??[])onState(id,"Disconnected"); }
      }
    };
    void poll();
    const timer = ACTIVE_PROJECT_STATES.includes(projectState ?? "") ? window.setInterval(() => void poll(), 700) : null;
    return () => { disposed = true; if (timer !== null) window.clearInterval(timer); };
  }, [connected, onState, projectId, projectState, updateState]);
  const bindAgent = useCallback((id: string) => { selectedAgent.current = id; }, []);
  return { token, setToken, connected, state, workspace, models, chat, sendChat, cancelChat, task, taskAgentId: task?.agentId ?? taskOwnerId, events, error, project, projectEvents, startProject, cancelProject, resolveProject, ownerInteraction, acknowledgeHandoff, connect, disconnect, run, cancel, bindAgent };
}
