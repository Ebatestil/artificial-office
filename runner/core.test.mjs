import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { canonicalWorkspace, isAllowedOrigin, isLoopback, parseJsonLine, safeEqual, transitionTask, validatePrompt } from "./core.mjs";

test("task state transitions reject impossible lifecycle changes",()=>{
 const task={state:"Queued"};
 assert.equal(transitionTask(task,"Running"),true);
 assert.equal(transitionTask(task,"Completed"),true);
 assert.equal(transitionTask(task,"Running"),false);
});

test("policy-blocked tasks cannot be transitioned to successful completion",()=>{
 const task={state:"Running"};
 assert.equal(transitionTask(task,"Blocked"),true);
 assert.equal(transitionTask(task,"Completed"),false);
 assert.equal(task.state,"Blocked");
});

test("JSONL parser accepts Codex events and redacts credentials",()=>{
 const fakeKey=`sk-${"A".repeat(30)}`;
 const event=parseJsonLine(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:fakeKey}}));
 assert.equal(event.type,"item.completed");
 assert.match(event.item.text,/\[REDACTED\]/);
 assert.equal(parseJsonLine("not json"),null);
});

test("workspace validation permits only the canonical approved root",async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),"office-root-"));
 const outside=await mkdtemp(path.join(os.tmpdir(),"office-outside-"));
 try{assert.equal(await canonicalWorkspace(root,root),root);await assert.rejects(canonicalWorkspace(root,outside),/approved project root/);}
 finally{await rm(root,{recursive:true,force:true});await rm(outside,{recursive:true,force:true});}
});

test("loopback, origin and constant-time token helpers reject remote origins",()=>{
 assert.equal(isLoopback("127.0.0.1"),true);assert.equal(isLoopback("::ffff:127.0.0.1"),true);assert.equal(isLoopback("192.168.1.2"),false);
 assert.equal(isAllowedOrigin("http://localhost:3000"),true);assert.equal(isAllowedOrigin("https://attacker.example"),false);
 assert.equal(safeEqual("pair","pair"),true);assert.equal(safeEqual("pair","other"),false);
});

test("task prompts are bounded",()=>{assert.equal(validatePrompt("  inspect safely  "),null);assert.ok(validatePrompt(" "));assert.ok(validatePrompt("x".repeat(4001)));});
