import fs from "node:fs/promises";
import path from "node:path";

const base=process.env.OFFICE_CDP??"http://127.0.0.1:9223",origin=process.env.OFFICE_URL??"http://localhost:3000",output=process.env.OFFICE_ARTIFACTS??".codex/pstack/runs/2026-12-14-office/artifacts-isolated";
await fs.mkdir(output,{recursive:true});
const target=await fetch(`${base}/json/new?about:blank`,{method:"PUT"}).then(async response=>{if(!response.ok)throw new Error(`Chrome target failed: ${response.status}`);return response.json();});
let id=0;const pending=new Map(),errors=[];const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
ws.addEventListener("message",({data})=>{const item=JSON.parse(data);if(item.id){const slot=pending.get(item.id);if(!slot)return;pending.delete(item.id);if(item.error)slot.reject(new Error(item.error.message));else slot.resolve(item.result);return;}if(item.method==="Runtime.consoleAPICalled"&&item.params.type==="error")errors.push(item.params.args.map(arg=>arg.value??arg.description).join(" "));});
function send(method,params={}){const call=++id;return new Promise((resolve,reject)=>{pending.set(call,{resolve,reject});ws.send(JSON.stringify({id:call,method,params}));const timer=setTimeout(()=>{if(pending.has(call)){pending.delete(call);reject(new Error(`${method} timed out`));}},30000);if(timer.unref)timer.unref();});}
const evaluate=async expression=>{const result=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);return result.result?.value;};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const screenshot=async name=>{const result=await send("Page.captureScreenshot",{format:"png",fromSurface:true});await fs.writeFile(path.join(output,name),Buffer.from(result.data,"base64"));};
await Promise.all([send("Page.enable"),send("Runtime.enable"),send("Network.enable")]);
await send("Page.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
await send("Page.navigate",{url:origin});await wait(12000);
await screenshot("office-live-1366x768.png");
const box=await evaluate(`(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
await send("Input.dispatchMouseEvent",{type:"mousePressed",x:box.x,y:box.y,button:"left",clickCount:1});await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:box.x,y:box.y,button:"left",clickCount:1});await wait(400);
const lock=await evaluate(`document.pointerLockElement===document.querySelector('canvas')`);
async function key(code,key,duration){await send("Input.dispatchKeyEvent",{type:"keyDown",code,key,windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0)});await wait(duration);await send("Input.dispatchKeyEvent",{type:"keyUp",code,key,windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0)});await wait(150);}
for(const [code,keyName,duration] of [["KeyW","w",3800],["KeyA","a",1250],["KeyD","d",350],["KeyW","w",650]])await key(code,keyName,duration);
await key("KeyD","d",1600);
await key("KeyW","w",1600);
const approach=await evaluate(`({text:document.body.innerText.slice(-600),position:[...document.querySelectorAll('.coordinates b')].map(item=>item.textContent),prompt:[...document.querySelectorAll('body *')].find(item=>item.childElementCount===0&&item.textContent.includes('Interact with Rudeus'))?.textContent??null})`);
if(approach.prompt)await key("KeyE","e",80);
await wait(1200);
const terminal=await evaluate(`({dialog:!!document.querySelector('[role="dialog"]'),labels:[...document.querySelectorAll('[aria-label]')].map(item=>item.getAttribute('aria-label')).filter(value=>/project terminal/i.test(value??'')),text:document.body.innerText.slice(-1600)})`);
if(terminal.dialog){await screenshot("project-terminal-expanded.png");await evaluate(`document.querySelector('[aria-label="Show compact terminal"]')?.click()`);await wait(600);await screenshot("project-terminal-compact.png");await evaluate(`document.querySelector('[aria-label="Minimize project terminal"]')?.click()`);await wait(400);await screenshot("project-terminal-minimized.png");await evaluate(`document.querySelector('[aria-label="Restore Project Manager terminal"]')?.click()`);await wait(400);}
const result={target:target.id,lock,approach,terminal,errors,screenshots:["office-live-1366x768.png","project-terminal-expanded.png","project-terminal-compact.png","project-terminal-minimized.png"]};
await fs.writeFile(path.join(output,"terminal-acceptance.json"),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
ws.close();await fetch(`${base}/json/close/${target.id}`).catch(()=>{});
