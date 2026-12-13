import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { createRunner, ROLE_INSTRUCTION_FILES, safeChildEnv } from "./server.mjs";
import { SUPPORTED_AGENT_ROLES } from "./core.mjs";

const taskBody=(overrides={})=>({role:"software-engineer",agentId:"agent-default",agentName:"Test Agent",workstationId:"west-01",prompt:"Read files only.",...overrides});
function fakeChild(){const child=new EventEmitter();child.pid=12345;child.stdout=new PassThrough();child.stderr=new PassThrough();child.killed=false;return child;}
async function fixture(t){const child=fakeChild();let killed=false,captured=null;const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:(exe,args,options)=>{captured={exe,args,options};return child;},stopProcess:()=>{killed=true;child.killed=true;}});const address=await runner.listen();const base=`http://127.0.0.1:${address.port}`;const headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};t.after(()=>new Promise((resolve)=>runner.server.close(resolve)));return{runner,child,base,headers,killed:()=>killed,captured:()=>captured};}

test("unauthorized task request is rejected",async(t)=>{const{base}=await fixture(t);const response=await fetch(`${base}/api/status`,{headers:{Origin:"http://localhost:3000"}});assert.equal(response.status,401);});

test("only one Codex task is active and arguments enforce sandbox plus native-only tools",async(t)=>{const{base,headers,killed,captured}=await fixture(t);const start=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-test-1",prompt:"Inspect files only."}))});assert.equal(start.status,202);const body=await start.json();assert.equal(body.task.state,"Queued");assert.equal(captured().options.shell,false);assert.ok(captured().args.includes("read-only"));assert.ok(captured().args.includes("--json"));assert.ok(captured().args.includes("--ephemeral"));assert.ok(captured().args.includes('approval_policy="never"'));assert.ok(captured().args.includes('web_search="disabled"'));assert.ok(captured().args.includes("mcp_servers={}"));assert.ok(!captured().args.includes("--ignore-rules"));assert.ok(!captured().args.includes("--dangerously-bypass-approvals-and-sandbox"));const second=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-test-2",prompt:"Another task."}))});assert.equal(second.status,409);const cancel=await fetch(`${base}/api/tasks/${body.task.id}/cancel`,{method:"POST",headers});assert.equal(cancel.status,200);assert.equal((await cancel.json()).task.state,"Cancelled");assert.equal(killed(),true);});

test("child environment retains saved CLI profile but excludes credential variables",()=>{
 const env=safeChildEnv({PATH:"path",USERPROFILE:"profile",APPDATA:"roaming",CODEX_HOME:"codex-home",SHELL:"bash",MSYSTEM:"MINGW64",OPENAI_API_KEY:"secret",GH_TOKEN:"secret",CODEX_SESSION_ID:"host-context",OTHER:"secret"});
 assert.deepEqual(env,{PATH:"path",USERPROFILE:"profile",APPDATA:"roaming",CODEX_HOME:"codex-home",SHELL:"bash",MSYSTEM:"MINGW64"});
});

test("wrong origin and unsupported roles are rejected",async(t)=>{const{base,headers}=await fixture(t);const hostile=await fetch(`${base}/api/status`,{headers:{...headers,Origin:"https://bad.example"}});assert.equal(hostile.status,403);const response=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({role:"unsupported-role",prompt:"test"}))});assert.equal(response.status,400);});

test("all six allowed roles load their trusted instructions and preserve distinct agent identities",async()=>{
 const headings={"project-manager":"# Project Manager","security-engineer":"# Security Engineer","software-engineer":"# Software Engineer","ui-ux-designer":"# UI/UX Designer",tester:"# Tester","ai-engineer":"# AI Engineer"};
 assert.deepEqual(Object.keys(ROLE_INSTRUCTION_FILES),SUPPORTED_AGENT_ROLES);
 for(const [index,role] of SUPPORTED_AGENT_ROLES.entries()){
  const child=fakeChild();let capturedArgs;const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:(_exe,args)=>{capturedArgs=args;return child;},stopProcess:()=>{child.killed=true;}});
  const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
  try{
   const agentId=`agent-role-${index}`,agentName=`Specialist ${index+1}`,workstationId=index<3?`west-0${index+1}`:`east-0${index-2}`;
   const response=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({role,agentId,agentName,workstationId,prompt:"Review the requested scope."}))});
   assert.equal(response.status,202,role);const {task}=await response.json();
   assert.equal(task.agentId,agentId);assert.equal(task.agentName,agentName);assert.equal(task.role,role);assert.equal(task.workstationId,workstationId);
   const prompt=capturedArgs.at(-1);assert.match(prompt,new RegExp(headings[role]));assert.match(prompt,new RegExp(`Registered agent ID: ${agentId}`));assert.match(prompt,new RegExp(`Agent name: ${agentName}`));assert.match(prompt,new RegExp(`Assigned workstation: ${workstationId}`));
   await fetch(`${base}/api/tasks/${task.id}/cancel`,{method:"POST",headers});
  }finally{await new Promise((resolve)=>runner.server.close(resolve));}
 }
});

test("same-role tasks remain isolated to their own agent identity",async(t)=>{
 const children=[];const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:()=>{const child=fakeChild();children.push(child);return child;},stopProcess:(child)=>{child.killed=true;}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>new Promise((resolve)=>runner.server.close(resolve)));
 const first=await(await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"same-role-a",agentName:"Engineer A",prompt:"Task A"}))})).json();
 await fetch(`${base}/api/tasks/${first.task.id}/cancel`,{method:"POST",headers});
 const second=await(await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"same-role-b",agentName:"Engineer B",workstationId:"east-02",prompt:"Task B"}))})).json();
 assert.notEqual(first.task.id,second.task.id);
 assert.equal(second.task.agentId,"same-role-b");
 assert.equal(second.task.agentName,"Engineer B");
 assert.equal(second.task.workstationId,"east-02");
 const oldEvents=await fetch(`${base}/api/tasks/${first.task.id}/events`,{headers});
 assert.equal(oldEvents.status,404);
 const current=await(await fetch(`${base}/api/tasks/current`,{headers})).json();
 assert.equal(current.task.agentId,"same-role-b");
 await fetch(`${base}/api/tasks/${second.task.id}/cancel`,{method:"POST",headers});
});

test("task identity rejects missing names, invalid IDs and executive desks",async(t)=>{
 const {base,headers}=await fixture(t);
 for(const invalid of [{agentName:""},{agentId:"bad.id"},{workstationId:"fries-executive"}]){
  const response=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody(invalid))});
  assert.equal(response.status,400);
 }
});


test("workspace overrides and CLI launch errors fail closed",async(t)=>{
 const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:()=>{throw new Error("CLI launch blocked by local policy.");}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`;
 const headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>new Promise((resolve)=>runner.server.close(resolve)));
 const outside=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify({...taskBody({agentId:"agent-x",prompt:"read only"}),workspace:"C:/outside"})});
 assert.equal(outside.status,403);
 const failed=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-x",prompt:"read only"}))});
 assert.equal(failed.status,503);assert.equal((await failed.json()).task.state,"Failed");
});

test("policy rejection preserves final response and never reports Completed",async(t)=>{
 const {base,headers,child}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-policy-test",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n`);
 child.stdout.write(`${JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"I could not inspect the file."}})}\n`);
 child.stdout.write(`${JSON.stringify({type:"turn.failed",error:{message:"CreateProcess rejected: blocked by policy while reading package.json"}})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 const result=(await response.json()).task;
 assert.equal(result.state,"Blocked");
 assert.equal(result.final,"I could not inspect the file.");
 assert.match(result.error,/blocked by policy/);
});

test("zero exit without successful turn event is not Completed",async(t)=>{
 const {base,headers,child}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-no-turn",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 assert.equal((await response.json()).task.state,"Failed");
});

test("non-interactive approval rejection in stderr marks task Blocked despite exit zero",async(t)=>{
 const {base,headers,child}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-approval-test",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stderr.write("This thread is configured to ask a human for approval. codex exec immediately rejects approval requests.\n");
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 const result=(await response.json()).task;
 assert.equal(result.state,"Blocked");
 assert.match(result.error,/configured to ask a human/);
});

test("a final refusal to read files cannot be marked Completed",async(t)=>{
 const {base,headers,child}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-refusal-test",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"item.completed",item:{type:"agent_message",phase:"final_answer",text:"I can't read the requested files because no file-reading tool is available."}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 const result=(await response.json()).task;
 assert.equal(result.state,"Failed");
 assert.match(result.error,/without reading/);
 assert.match(result.final,/can't read/);
});

test("successful read-only command and turn events complete the task",async(t)=>{
 const {base,headers,child}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-read-test",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"item.completed",item:{id:"read-1",type:"command_execution",command:"Get-Content package.json",aggregated_output:"{\\\"name\\\":\\\"artificial-office\\\"}",exit_code:0,status:"completed"}})}\n${JSON.stringify({type:"item.completed",item:{type:"agent_message",phase:"final_answer",text:"The package name is artificial-office."}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 const result=(await response.json()).task;
 assert.equal(result.state,"Completed");
});

test("MCP and web search JSONL events are blocked",async(t)=>{
 const {base,headers,child,killed}=await fixture(t);
 const started=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"agent-external-tool",prompt:"Read package.json."}))});
 const {task}=await started.json();
 child.stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"item.started",item:{id:"mcp-1",type:"mcp_tool_call",server:"node_repl",tool:"execute"}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 child.emit("close",0);
 const response=await fetch(`${base}/api/tasks/${task.id}/events?after=0`,{headers});
 const result=(await response.json()).task;
 assert.equal(result.state,"Blocked");
 assert.match(result.error,/external MCP/);
 assert.equal(killed(),true);
});
