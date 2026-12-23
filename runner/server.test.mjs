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
test("model choices are visible before pairing only to the local app",async(t)=>{const{base}=await fixture(t);const local=await fetch(`${base}/api/models`,{headers:{Origin:"http://localhost:3000"}});assert.equal(local.status,200);assert.ok(Array.isArray((await local.json()).models));const other=await fetch(`${base}/api/models`,{headers:{Origin:"https://bad.example"}});assert.equal(other.status,403);});

test("Project Manager chat writes in the workspace and resumes one conversation",async(t)=>{
 const children=[],argsSeen=[];
 const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:(_exe,args)=>{argsSeen.push(args);const child=fakeChild();children.push(child);return child;},stopProcess:()=>{}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>new Promise((resolve)=>runner.server.close(resolve)));
 const first=await fetch(`${base}/api/chat`,{method:"POST",headers,body:JSON.stringify({message:"Create flower.html with a flower heading."})});
 assert.equal(first.status,202);
 assert.ok(argsSeen[0].includes("workspace-write"));
 assert.ok(argsSeen[0].some(arg=>arg.includes('office_git={tool_timeout_sec=600,default_tools_approval_mode="approve"')));
 assert.ok(!argsSeen[0].includes('--dangerously-bypass-approvals-and-sandbox'));
 assert.ok(!argsSeen[0].includes("--ephemeral"));
 const busy=await fetch(`${base}/api/chat`,{method:"POST",headers,body:JSON.stringify({message:"Another request"})});
 assert.equal(busy.status,409);
 children[0].stdout.write(`${JSON.stringify({type:"thread.started",thread_id:"12345678-1234-1234-1234-123456789abc"})}\n${JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"I made flower.html."}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 children[0].emit("close",0);
 const finished=await(await fetch(`${base}/api/chat`,{headers})).json();
 assert.equal(finished.chat.state,"Idle");
 assert.equal(finished.chat.messages.at(-1).text,"I made flower.html.");
 const second=await fetch(`${base}/api/chat`,{method:"POST",headers,body:JSON.stringify({message:"Now make the flower pink."})});
 assert.equal(second.status,202);
 assert.deepEqual(argsSeen[1].slice(0,3),["codex-test","exec","resume"]);
 assert.ok(argsSeen[1].includes("12345678-1234-1234-1234-123456789abc"));
 assert.ok(argsSeen[1].some(arg=>arg.includes('office_git={tool_timeout_sec=600,default_tools_approval_mode="approve"')));
 children[1].stdout.write(`${JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"The flower is pink."}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
 children[1].emit("close",0);
 const history=await(await fetch(`${base}/api/chat`,{headers})).json();
 assert.equal(history.chat.messages.length,4);
});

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
 t.after(()=>{for(const child of children)child.emit("close",1);return new Promise((resolve)=>runner.server.close(resolve));});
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

test("project API executes one validated specialist stage at a time and consolidates the real mocked deliverables",async(t)=>{
 const children=[],prompts=[];
 const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:(exe,args)=>{prompts.push(args.at(-1));const child=fakeChild();children.push(child);return child;},stopProcess:(child)=>{child.killed=true;}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>new Promise((resolve)=>runner.server.close(resolve)));
 const team=[
  {id:"pm-1",name:"Manager",roleId:"project-manager",workstationId:"west-01"},
  {id:"design-1",name:"Designer",roleId:"ui-ux-designer",workstationId:"west-02"},
  {id:"software-1",name:"Engineer",roleId:"software-engineer",workstationId:"west-03"},
  {id:"security-1",name:"Security",roleId:"security-engineer",workstationId:"east-01"},
  {id:"tester-1",name:"Tester",roleId:"tester",workstationId:"east-02"},
  {id:"ai-1",name:"AI Engineer",roleId:"ai-engineer",workstationId:"east-03"},
 ];
 const started=await fetch(`${base}/api/projects`,{method:"POST",headers,body:JSON.stringify({objective:"Read-only team review",team})});
 assert.equal(started.status,202);const {project}=await started.json();assert.ok(["Queued","Planning","Running"].includes(project.state));
 const concurrent=await fetch(`${base}/api/tasks`,{method:"POST",headers,body:JSON.stringify(taskBody({agentId:"solo",prompt:"read"}))});assert.equal(concurrent.status,409);
 const waitForChild=async(count)=>{for(let i=0;i<100&&children.length<count;i++)await new Promise((resolve)=>setTimeout(resolve,10));assert.equal(children.length,count);};
 const handoffAcks=new Set();
 const acknowledgeNextHandoff=async()=>{let target=null;for(let i=0;i<150&&!target;i++){const body=await(await fetch(`${base}/api/projects/${project.id}/events?after=0`,{headers})).json();target=body.events.find((event)=>event.type==="HandoffStarted"&&!handoffAcks.has(event.id));if(!target)await new Promise((resolve)=>setTimeout(resolve,10));}assert.ok(target,"expected a physical handoff event");handoffAcks.add(target.id);for(const agentId of [target.fromAgentId,target.toAgentId]){const ack=await fetch(`${base}/api/projects/${project.id}/handoffs/ack`,{method:"POST",headers,body:JSON.stringify({eventId:target.id,agentId,outcome:"arrived"})});assert.equal(ack.status,200);}};
 for(let index=0;index<7;index++){
  if(index>0)await acknowledgeNextHandoff();
  await waitForChild(index+1);
  let final=`Verified deliverable ${index}.`;
  if(index===0)final=JSON.stringify({mode:"multi-agent",summary:"A full read-only review uses the available specialist perspectives.",directTask:null,assignments:team.slice(1).map((agent,index)=>({roleId:agent.roleId,agentId:agent.id,reason:`This review requests a ${agent.roleId} perspective.`,instructions:`Review ${agent.roleId}.`,dependsOn:index?[team[index].roleId]:[]}))});
  children[index].stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"item.completed",item:{type:"agent_message",text:final}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);
  children[index].emit("close",0);
 }
 for(let i=0;i<100;i++){
  const response=await fetch(`${base}/api/projects/${project.id}/events?after=0`,{headers});
  const current=(await response.json()).project;
  if(current.state==="Completed")break;
  await new Promise((resolve)=>setTimeout(resolve,10));
 }
 const response=await fetch(`${base}/api/projects/${project.id}/events?after=0`,{headers});const body=await response.json();const result=body.project;
 assert.equal(result.state,"Completed");assert.equal(result.tasks.length,7);assert.equal(result.deliverables.length,7);assert.equal(result.finalReport,"Verified deliverable 6.");
 for(let i=0;i<7;i++){const expected=team[i===0||i===6?0:i].id;assert.match(prompts[i],new RegExp(`Registered agent ID: ${expected}`));}
 assert.match(prompts[1],/Read-only team review/);assert.match(prompts[2],/Verified deliverable 1/);assert.match(prompts[6],/Verified deliverable 5/);
 const physicalEvents=body.events.map((event)=>event.type);
 assert.ok(physicalEvents.includes("HandoffStarted"));assert.ok(physicalEvents.includes("HandoffCompleted"));assert.ok(physicalEvents.includes("ProjectReportReady"));
});

test("blocked specialist stops dependencies and project cancellation stops the active child",async(t)=>{
 const children=[];const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:()=>{const child=fakeChild();children.push(child);return child;},stopProcess:(child)=>{child.killed=true;}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>{for(const child of children)child.emit("close",1);return new Promise((resolve)=>runner.server.close(resolve));});
 const team=[
  {id:"pm-1",name:"Manager",roleId:"project-manager",workstationId:"west-01"},{id:"design-1",name:"Designer",roleId:"ui-ux-designer",workstationId:"west-02"},{id:"software-1",name:"Engineer",roleId:"software-engineer",workstationId:"west-03"},{id:"security-1",name:"Security",roleId:"security-engineer",workstationId:"east-01"},{id:"tester-1",name:"Tester",roleId:"tester",workstationId:"east-02"},{id:"ai-1",name:"AI Engineer",roleId:"ai-engineer",workstationId:"east-03"},
 ];
 const waitForChild=async(count)=>{for(let i=0;i<100&&children.length<count;i++)await new Promise((resolve)=>setTimeout(resolve,10));assert.equal(children.length,count);};
 const start=async()=>{const response=await fetch(`${base}/api/projects`,{method:"POST",headers,body:JSON.stringify({objective:"Inspect project safely",team})});assert.equal(response.status,202);return(await response.json()).project;};
 const first=await start();await waitForChild(1);
 const plan={mode:"multi-agent",summary:"A read-only specialist review.",directTask:null,assignments:team.slice(1).map((agent,index)=>({roleId:agent.roleId,agentId:agent.id,reason:`The objective asks for ${agent.roleId} input.`,instructions:"Review the objective.",dependsOn:index?[team[index].roleId]:[]}))};
 children[0].stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"item.completed",item:{type:"agent_message",text:JSON.stringify(plan)}})}\n${JSON.stringify({type:"turn.completed",status:"completed"})}\n`);children[0].emit("close",0);
 let firstHandoff;for(let i=0;i<100&&!firstHandoff;i++){const body=await(await fetch(`${base}/api/projects/${first.id}/events?after=0`,{headers})).json();firstHandoff=body.events.find((event)=>event.type==="HandoffStarted");if(!firstHandoff)await new Promise((resolve)=>setTimeout(resolve,10));}assert.ok(firstHandoff);for(const agentId of [firstHandoff.fromAgentId,firstHandoff.toAgentId])await fetch(`${base}/api/projects/${first.id}/handoffs/ack`,{method:"POST",headers,body:JSON.stringify({eventId:firstHandoff.id,agentId,outcome:"arrived"})});
 await waitForChild(2);children[1].stdout.write(`${JSON.stringify({type:"turn.started"})}\n${JSON.stringify({type:"turn.failed",error:{message:"CreateProcess rejected: blocked by policy reading source."}})}\n`);children[1].emit("close",0);
 let incidentHandoff;for(let i=0;i<100&&!incidentHandoff;i++){const body=await(await fetch(`${base}/api/projects/${first.id}/events?after=0`,{headers})).json();incidentHandoff=body.events.find((event)=>event.type==="IncidentHandoffStarted");if(!incidentHandoff)await new Promise((resolve)=>setTimeout(resolve,10));}assert.ok(incidentHandoff);for(const agentId of [incidentHandoff.fromAgentId,incidentHandoff.toAgentId])await fetch(`${base}/api/projects/${first.id}/handoffs/ack`,{method:"POST",headers,body:JSON.stringify({eventId:incidentHandoff.id,agentId,outcome:"arrived"})});
 let firstResult;for(let i=0;i<100;i++){const response=await fetch(`${base}/api/projects/${first.id}/events?after=0`,{headers});firstResult=(await response.json()).project;if(firstResult.state==="AwaitingOwnerDecision")break;await new Promise((resolve)=>setTimeout(resolve,10));}
 assert.equal(firstResult.state,"AwaitingOwnerDecision");assert.equal(firstResult.tasks[2].state,"Queued");assert.match(firstResult.finalReport,/no successful final report/i);assert.equal(firstResult.incidents[0].category,"PermissionDenial");assert.equal(children.length,2);
 const cancelPaused=await fetch(`${base}/api/projects/${first.id}/cancel`,{method:"POST",headers});assert.equal(cancelPaused.status,200);
 const second=await start();await waitForChild(3);
 const cancel=await fetch(`${base}/api/projects/${second.id}/cancel`,{method:"POST",headers});assert.equal(cancel.status,200);assert.equal(children[2].killed,true);children[2].emit("close",1);
 const cancelled=await(await fetch(`${base}/api/projects/${second.id}/events?after=0`,{headers})).json();assert.equal(cancelled.project.state,"Cancelled");assert.equal(cancelled.project.tasks[0].state,"Cancelled");assert.match(cancelled.project.finalReport,/Project cancelled/);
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


test("PM delegates a registered worker and publishes actual execution events", async t => {
 const children=[], calls=[];
 const runner=await createRunner({port:0,entry:"codex-test",login:true,spawnProcess:(_exe,args)=>{calls.push(args);const child=fakeChild();children.push(child);return child;},stopProcess:child=>{child.killed=true;child.emit("close",1);}});
 const address=await runner.listen(),base=`http://127.0.0.1:${address.port}`,headers={Origin:"http://localhost:3000","Content-Type":"application/json",Authorization:`Bearer ${runner.token}`};
 t.after(()=>new Promise(resolve=>runner.server.close(resolve)));
 const team=[{id:"engineer",name:"Jarvis",roleId:"software-engineer",workstationId:"west-02"}];
 assert.equal((await fetch(`${base}/api/chat`,{method:"POST",headers,body:JSON.stringify({message:"Build a page",team})})).status,202);
 const config=calls[0].find(arg=>arg.includes("OFFICE_WORKER_TURN="));
 const turn=config.match(/OFFICE_WORKER_TURN="([a-f0-9]+)"/)[1];
 const invalid=await fetch(`${base}/api/chat/delegate`,{method:"POST",headers,body:JSON.stringify({turn,agentId:"unknown",task:"Build"})}); assert.equal(invalid.status,400);
 const pending=fetch(`${base}/api/chat/delegate`,{method:"POST",headers,body:JSON.stringify({turn,agentId:"engineer",task:"Build a page"})});
 for(let i=0;i<50&&children.length<2;i++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(children.length,2); assert.ok(calls[1].includes("workspace-write"));
 let chat=(await(await fetch(`${base}/api/chat`,{headers})).json()).chat;
 assert.equal(chat.workers.engineer,"Running"); assert.equal(chat.workerEvents.at(-1).type,"TaskStarted");
 children[1].stdout.write(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"Created page."}})+"\n"+JSON.stringify({type:"turn.completed"})+"\n");children[1].emit("close",0);
 const result=await(await pending).json();assert.equal(result.state,"Completed");assert.equal(result.report,"Created page.");
 chat=(await(await fetch(`${base}/api/chat`,{headers})).json()).chat;assert.equal(chat.workerEvents.at(-1).type,"TaskCompleted");
 const cancelled=fetch(`${base}/api/chat/delegate`,{method:"POST",headers,body:JSON.stringify({turn,agentId:"engineer",task:"More work"})});
 for(let i=0;i<50&&children.length<3;i++)await new Promise(resolve=>setTimeout(resolve,10));
 await fetch(`${base}/api/chat/cancel`,{method:"POST",headers});assert.equal((await(await cancelled).json()).state,"Failed");assert.equal(children[2].killed,true);
 assert.equal((await fetch(`${base}/api/chat/delegate`,{method:"POST",headers,body:JSON.stringify({turn,agentId:"engineer",task:"Stale"})})).status,409);
});
