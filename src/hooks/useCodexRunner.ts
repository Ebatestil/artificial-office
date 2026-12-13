"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentRecord } from "@/lib/agents/agent-registry";
import type { ExecutionEvent, ExecutionState, RunnerTask } from "@/lib/agents/execution-types";

const RUNNER = "http://127.0.0.1:4179";
async function jsonRequest(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`${RUNNER}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });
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
  const [task, setTask] = useState<RunnerTask | null>(null);
  const [taskOwnerId, setTaskOwnerId] = useState("");
  const [events, setEvents] = useState<ExecutionEvent[]>([]);
  const [error, setError] = useState("");
  const offset = useRef(0);
  const selectedAgent = useRef("");
  const taskOwner = useRef("");
  const activeToken = useRef("");
  const updateState = useCallback((next: ExecutionState) => {
    setState(next);
    const owner = taskOwner.current || selectedAgent.current;
    if (owner) onState(owner, next);
  }, [onState]);
  const connect = useCallback(async () => {
    setError("");
    try {
      const health = await fetch(`${RUNNER}/health`);
      if (!health.ok) throw new Error("Local runner is unavailable.");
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
    } catch (cause) {
      activeToken.current = "";
      setConnected(false);
      updateState("Disconnected");
      setError(cause instanceof Error ? cause.message : "Could not connect to local runner.");
    }
  }, [token, updateState]);
  const disconnect = useCallback(() => {
    if (task && ["Queued", "Running"].includes(task.state)) return;
    activeToken.current = "";
    setConnected(false);
    setToken("");
    updateState("Disconnected");
    setError("");
  }, [task, updateState]);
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
        setTask(result.task);
        setEvents((current) => [...current, ...result.events].slice(-120));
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
  const bindAgent = useCallback((id: string) => { selectedAgent.current = id; }, []);
  return { token, setToken, connected, state, workspace, task, taskAgentId: task?.agentId ?? taskOwnerId, events, error, connect, disconnect, run, cancel, bindAgent };
}
