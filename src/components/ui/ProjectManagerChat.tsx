"use client";



import { useEffect, useRef, useState, type FormEvent } from "react";

import type { AgentRecord } from "@/lib/agents/agent-registry";

import type { OfficeChat } from "@/hooks/useCodexRunner";



type Recognition = { lang: string; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };

type Props = { agents: readonly AgentRecord[]; models: readonly { id: string; name: string }[]; chat: OfficeChat; connected: boolean; error: string; onSend: (message: string, model: string) => Promise<boolean>; onCancel: () => void; onClose: () => void };



export default function ProjectManagerChat({ agents, models, chat, connected, error, onSend, onCancel, onClose }: Props) {

  const [message, setMessage] = useState("");

  const [model, setModel] = useState("");

  const [voice, setVoice] = useState(false);

  const [listening, setListening] = useState(false);

  const [voiceError, setVoiceError] = useState("");

  const [teamOpen, setTeamOpen] = useState(false);

  const recognition = useRef<Recognition | null>(null);

  const spoken = useRef(chat.messages.length);

  const scrollEnd = useRef<HTMLDivElement>(null);

  useEffect(() => { scrollEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [chat.messages.length, chat.state]);

  useEffect(() => {

    if (!voice || !window.speechSynthesis) return;

    if (spoken.current >= chat.messages.length) return;

    spoken.current = chat.messages.length;

    const latest = chat.messages.at(-1);

    if (latest?.role !== "assistant") return;

    window.speechSynthesis.cancel();

    window.speechSynthesis.speak(new SpeechSynthesisUtterance(latest.text.slice(0, 1800)));

  }, [voice, chat.messages]);

  useEffect(() => () => { recognition.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  const dictate = () => {

    if (listening) { recognition.current?.stop(); return; }

    const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

    if (!Constructor) { setVoiceError("Dictation is unavailable in this browser."); return; }

    const instance = new Constructor(); instance.lang = navigator.language || "en-US";

    instance.onresult = (event) => { const words = event.results[0]?.[0]?.transcript?.trim(); if (words) setMessage((value) => [value.trim(), words].filter(Boolean).join(" ")); };

    instance.onend = () => setListening(false);

    instance.onerror = () => { setListening(false); setVoiceError("Microphone input stopped. Check browser permission."); };

    recognition.current = instance; setVoiceError("");

    try { instance.start(); setListening(true); } catch { setVoiceError("Could not start microphone input."); }

  };

  const submit = async (event: FormEvent) => { event.preventDefault(); const text = message.trim(); if (!text || chat.state === "Running") return; if (await onSend(text, model)) setMessage(""); };

  const busy = chat.state === "Running";

  return <div className="pointer-events-none fixed inset-0 z-[1100] flex items-stretch justify-end sm:p-3" role="presentation">

    <section role="dialog" aria-modal="false" aria-labelledby="pm-chat-title" className="pointer-events-auto flex h-full w-full flex-col overflow-hidden border border-cyan-200/20 bg-[#081321]/[.97] text-slate-100 shadow-[0_24px_80px_#000a] sm:rounded-2xl sm:w-[min(440px,55vw)]">

      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-cyan-200/30 bg-cyan-200/10 font-bold text-cyan-100">R</div><div className="min-w-0 flex-1"><h2 id="pm-chat-title" className="font-semibold">{agents.find((agent) => agent.roleId === "project-manager")?.name ?? "Rudeus"} <span className="text-sm font-normal text-slate-400">· Project Manager</span></h2><p className={`text-xs ${connected ? "text-emerald-200" : "text-amber-200"}`}>{connected ? "Local workspace connected" : "Connecting to local workspace…"}</p></div><button type="button" onClick={onClose} aria-label="Close conversation" className="rounded-lg border border-white/10 px-3 py-2 text-slate-200 hover:bg-white/5">✕</button></header>

      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2.5 text-sm sm:px-6"><label htmlFor="pm-model" className="text-slate-300">Model</label><select id="pm-model" value={model} onChange={(event) => setModel(event.target.value)} disabled={busy} className="min-w-[150px] flex-1 rounded-lg border border-white/15 bg-[#050d17] px-2 py-2 text-slate-100"><option value="">Codex default</option>{models.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" onClick={dictate} aria-pressed={listening} className="rounded-lg border border-white/15 px-3 py-2 text-cyan-100">{listening ? "Stop mic" : "🎙 Dictate"}</button><button type="button" onClick={() => { setVoice((value) => !value); window.speechSynthesis?.cancel(); }} aria-pressed={voice} className="rounded-lg border border-white/15 px-3 py-2 text-cyan-100">{voice ? "🔊 Voice on" : "🔇 Voice off"}</button><button type="button" onClick={() => setTeamOpen((value) => !value)} aria-expanded={teamOpen} className="rounded-lg border border-white/15 px-3 py-2 text-slate-200">Team</button></div>

      {busy && <div className="shrink-0 border-b border-white/10 px-4 py-3 sm:px-6" role="status"><div className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-200">Live team progress</div><div className="space-y-1">{agents.filter(agent => agent.roleId !== "project-manager").map(agent => { const state = chat.workers?.[agent.id] ?? "Waiting"; return <div key={agent.id} className="flex items-center justify-between gap-2 text-sm"><span>{agent.name} <span className="text-xs text-slate-400">· {agent.roleId.replaceAll("-", " ")}</span></span><span className={state === "Running" ? "text-cyan-200" : state === "Completed" ? "text-emerald-200" : "text-slate-400"}>{state === "Running" ? "Working" : state}</span></div>; })}</div></div>}

      {teamOpen && <div className="flex shrink-0 flex-wrap gap-2 border-b border-white/10 px-4 py-2 sm:px-6">{agents.map((agent) => <span key={agent.id} className="rounded-full border border-white/15 px-2.5 py-1 text-xs text-slate-300">{agent.name} · {agent.roleId.replaceAll("-", " ")}</span>)}</div>}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-8" aria-live="polite">{chat.messages.length === 0 && <div className="mx-auto mt-14 max-w-md text-center"><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full border border-cyan-200/20 bg-cyan-200/10 text-2xl font-bold text-cyan-100">R</div><p className="text-lg font-semibold">What should we make together?</p><p className="mt-2 text-sm leading-6 text-slate-400">Ask me to build, change, or explain something in this project. I can work in the local workspace and keep our conversation going.</p></div>}{chat.messages.map((item, index) => <article key={`${index}-${item.at}`} className={`max-w-[90%] rounded-2xl border px-4 py-3 ${item.role === "user" ? "ml-auto border-cyan-200/20 bg-cyan-200/[.08]" : "mr-auto border-white/10 bg-white/[.04]"}`}><div className="mb-1 text-xs text-slate-400">{item.role === "user" ? "You" : "Rudeus"} · {new Date(item.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</div><p className="whitespace-pre-wrap break-words text-[15px] leading-6">{item.text}</p></article>)}{busy && <p className="text-sm text-cyan-100" role="status">Rudeus is working in the project…</p>}<div ref={scrollEnd} /></div>

      {(error || chat.error || voiceError) && <p role="alert" className="border-t border-rose-200/15 px-4 py-2 text-sm text-rose-200 sm:px-6">{voiceError || error || chat.error}</p>}

      <form onSubmit={submit} className="shrink-0 border-t border-white/10 px-4 py-3 sm:px-6"><label htmlFor="pm-message" className="sr-only">Message Project Manager</label><div className="flex items-end gap-2 rounded-xl border border-white/15 bg-[#050d17] p-2"><textarea id="pm-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={4000} rows={2} disabled={!connected || busy} placeholder={busy ? "Rudeus is working…" : "Ask Rudeus to make something…"} className="max-h-36 min-h-14 flex-1 resize-y bg-transparent px-2 py-2 text-[15px] text-slate-100 outline-none placeholder:text-slate-400 disabled:opacity-60" /><button type="submit" disabled={!connected || busy || !message.trim()} className="rounded-lg border border-cyan-200/30 bg-cyan-200/10 px-4 py-3 text-sm font-semibold text-cyan-50 disabled:opacity-40">Send</button></div>{busy && <button type="button" onClick={onCancel} className="mt-2 text-sm text-rose-200 underline">Stop request</button>}</form>

    </section>

  </div>;

}

