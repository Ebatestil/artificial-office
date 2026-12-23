import fs from "node:fs/promises";
import path from "node:path";

const base=process.env.OFFICE_CDP??"http://127.0.0.1:9223",origin=process.env.OFFICE_URL??"http://localhost:3000",output=process.env.OFFICE_ARTIFACTS??".codex/pstack/runs/2026-12-14-office/artifacts-isolated";
const start=Number(process.env.OFFICE_SCENARIO_START??1),end=Number(process.env.OFFICE_SCENARIO_END??14),repetition=Number(process.env.OFFICE_SCENARIO_REPETITION??1);
await fs.mkdir(output,{recursive:true});
const target=await fetch(`${base}/json/new?about:blank`,{method:"PUT"}).then(async response=>{if(!response.ok)throw new Error(`Chrome target failed: ${response.status}`);return response.json();});
let id=0;const pending=new Map(),requests=[],errors=[],exceptions=[];const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
ws.addEventListener("message",({data})=>{const item=JSON.parse(data);if(item.id){const slot=pending.get(item.id);if(!slot)return;pending.delete(item.id);if(item.error)slot.reject(new Error(item.error.message));else slot.resolve(item.result);return;}if(item.method==="Network.requestWillBeSent")requests.push({method:item.params.request.method,url:item.params.request.url});if(item.method==="Runtime.consoleAPICalled"&&item.params.type==="error")errors.push(item.params.args.map(arg=>arg.value??arg.description).join(" "));if(item.method==="Runtime.exceptionThrown")exceptions.push({message:item.params.exceptionDetails.text,stack:item.params.exceptionDetails.stackTrace?.callFrames.slice(0,6).map(frame=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}`)});});
function send(method,params={}){const call=++id;return new Promise((resolve,reject)=>{pending.set(call,{resolve,reject});ws.send(JSON.stringify({id:call,method,params}));const timer=setTimeout(()=>{if(pending.has(call)){pending.delete(call);reject(new Error(`${method} timed out`));}},120000);if(timer.unref)timer.unref();});}
const evaluate=async(expression)=>{const result=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);return result.result?.value;};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const screenshot=async name=>{const result=await send("Page.captureScreenshot",{format:"png",fromSurface:true});await fs.writeFile(path.join(output,name),Buffer.from(result.data,"base64"));};
await Promise.all([send("Page.enable"),send("Runtime.enable"),send("Network.enable"),send("Log.enable")]);
await send("Page.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
const roster=[["project-manager","Rudeus","project-manager.glb","west-01"],["software-engineer","Tony Stark","software-engineer.glb","west-02"],["security-engineer","Jarvis","security-engineer.glb","west-03"],["ui-ux-designer","Elon Musk","ui-ux-designer.glb","east-01"],["tester","Edith","tester.glb","east-02"],["ai-engineer","Friday","ai-engineer.glb","east-03"]].map(([roleId,name,model,workstationId],index)=>({id:`animation-test-${index+1}`,roleId,name,modelPath:`/models/agents/${model}`,workstationId,createdAt:new Date(0).toISOString(),lifecycleStatus:"Available",executionStatus:"disconnected"}));
await send("Page.addScriptToEvaluateOnNewDocument",{source:`localStorage.setItem('artificial-office-agents:v1',${JSON.stringify(JSON.stringify({version:1,agents:roster}))})`});
await send("Page.navigate",{url:origin});await wait(12000);
await evaluate(`([...document.querySelectorAll('button')].find(button=>button.textContent.includes('Open animation playground')))?.click()`);
await wait(1000);
const scenarioLabels=await evaluate(`[...document.querySelector('.playground-panel > label select').options].map(option=>({label:option.textContent,value:option.value}))`);
await screenshot("animation-playground.png");
const getSelect=label=>`[...document.querySelectorAll('.playground-panel label')].find(item=>item.querySelector('select')&&item.childNodes[0]?.textContent.trim()===${JSON.stringify(label)}).querySelector('select')`;
await evaluate(`(()=>{const select=document.querySelector('.playground-panel > label select'),setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,'lifecycle');select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
await evaluate(`(()=>{const select=${getSelect("Playback speed")};const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,'2');select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
await evaluate(`(()=>{const select=${getSelect("Agent")};const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,'software-engineer');select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
await evaluate(`(()=>{const select=${getSelect("Target")};const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,'security-engineer');select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
await evaluate(`(()=>{const select=${getSelect("Preview animation")};const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,'Work');select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
await evaluate(`document.querySelector('.playground-actions button')?.click()`);
await evaluate(`(async()=>{const start=Date.now();while(Date.now()-start<3000){if(document.querySelector('.playground-panel [aria-live="polite"]')?.textContent.includes('running'))return true;await new Promise(resolve=>setTimeout(resolve,50))}return false})()`);
await evaluate(`document.querySelector('.playground-actions button:nth-child(3)')?.click()`);await wait(250);
const paused=await evaluate(`document.querySelector('.playground-panel [aria-live="polite"]')?.textContent`);
await evaluate(`document.querySelector('.playground-actions button:nth-child(4)')?.click()`);
await evaluate(`(async()=>{const start=Date.now();let running=false;while(Date.now()-start<20000){const status=document.querySelector('.playground-panel [aria-live="polite"]')?.textContent??'';if(status.includes('running'))running=true;if(running&&status.includes('finished'))return true;await new Promise(resolve=>setTimeout(resolve,100))}return false})()`);
await evaluate(`document.querySelector('.playground-actions button:nth-child(2)')?.click()`);await wait(250);
await evaluate(`document.querySelector('.playground-actions button:nth-child(5)')?.click()`);await wait(100);
const stopped=await evaluate(`document.querySelector('.playground-panel [aria-live="polite"]')?.textContent`);
await evaluate(`document.querySelector('.playground-actions button:nth-child(6)')?.click()`);
const controls={agent:await evaluate(getSelect("Agent")+".value"),target:await evaluate(getSelect("Target")+".value"),animation:await evaluate(getSelect("Preview animation")+".value"),speed:await evaluate(getSelect("Playback speed")+".value"),paused,stopped};
const selectScenario=async(value)=>evaluate(`(()=>{const select=document.querySelector('.playground-panel label select');const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(select,${JSON.stringify(value)});select.dispatchEvent(new Event('change',{bubbles:true}));return select.value})()`);
const scenarios=[];
for(let index=start-1;index<Math.min(end,scenarioLabels.length);index++){
 await selectScenario(scenarioLabels[index].value);
 await evaluate(`document.querySelector('.playground-actions button')?.click()`);
 if(index+1===3){await wait(900);await screenshot("speech-bubbles.png");}
 if(index+1===9){await wait(900);await screenshot("incident-reporting.png");}
 const result=await evaluate(`(async()=>{const start=Date.now();let running=false;while(Date.now()-start<120000){const status=document.querySelector('.playground-panel [aria-live="polite"]')?.textContent??'';if(status.includes('running'))running=true;if(running&&status.includes('finished'))return{status,elapsedMs:Date.now()-start,bubbles:document.querySelectorAll('.speech-bubble').length};await new Promise(resolve=>setTimeout(resolve,100));}return{status:document.querySelector('.playground-panel [aria-live="polite"]')?.textContent??'',timeout:true}})()`);
 scenarios.push({repetition,index:index+1,label:scenarioLabels[index].label,...result});
 console.log(JSON.stringify(scenarios.at(-1)));
 if(result.timeout)throw new Error(`Scenario did not finish: ${scenarioLabels[index].label}`);
}
const isolated={scenarioCount:scenarioLabels.length,repetition,range:[start,end],controls,scenarios,forbiddenRunnerPosts:requests.filter(request=>request.method!=="GET"&&/\/api\/(projects|tasks)/.test(new URL(request.url).pathname)),requests:requests.filter(request=>/\/api\/(projects|tasks|runner)/.test(new URL(request.url).pathname)),errors,exceptions};
const artifact=`animation-acceptance-${repetition}-${start}-${end}.json`;
await fs.writeFile(path.join(output,artifact),JSON.stringify(isolated,null,2));
await evaluate(`document.querySelector('.playground-actions button:nth-child(5)')?.click()`);
ws.close();await fetch(`${base}/json/close/${target.id}`).catch(()=>{});
console.log(JSON.stringify({artifact:path.join(output,artifact),scenarioCount:scenarioLabels.length,repetition,range:[start,end],failures:scenarios.filter(item=>item.timeout),forbiddenRunnerPosts:isolated.forbiddenRunnerPosts,errors,exceptions},null,2));
