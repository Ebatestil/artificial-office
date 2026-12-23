import fs from "node:fs/promises";
import path from "node:path";

const base=process.env.OFFICE_CDP??"http://127.0.0.1:9223",origin=process.env.OFFICE_URL??"http://localhost:3000",output=process.env.OFFICE_ARTIFACTS??".codex/pstack/runs/2026-12-14-office/artifacts-isolated";
const sampleMs=Number(process.env.OFFICE_SAMPLE_MS??4000),rounds=Number(process.env.OFFICE_ROUNDS??3),warmupMs=Number(process.env.OFFICE_WARMUP_MS??1800);
const allPresets=[["performance",30],["low",30],["medium",45],["high",60],["auto",60]],selected=new Set((process.env.OFFICE_PRESETS??"performance,low,medium,high,auto").split(","));
await fs.mkdir(output,{recursive:true});
const target=await fetch(`${base}/json/new?about:blank`,{method:"PUT"}).then(async response=>{if(!response.ok)throw new Error(`Chrome target failed: ${response.status}`);return response.json();});
let id=0;const pending=new Map(),errors=[],warnings=[];const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
ws.addEventListener("message",({data})=>{const item=JSON.parse(data);if(item.id){const slot=pending.get(item.id);if(!slot)return;pending.delete(item.id);if(item.error)slot.reject(new Error(item.error.message));else slot.resolve(item.result);return;}if(item.method==="Runtime.consoleAPICalled"&&item.params.type==="error")errors.push(item.params.args.map(arg=>arg.value??arg.description).join(" "));if(item.method==="Runtime.consoleAPICalled"&&item.params.type==="warning")warnings.push(item.params.args.map(arg=>arg.value??arg.description).join(" "));});
function send(method,params={}){const call=++id;return new Promise((resolve,reject)=>{pending.set(call,{resolve,reject});ws.send(JSON.stringify({id:call,method,params}));const timer=setTimeout(()=>{if(pending.has(call)){pending.delete(call);reject(new Error(`${method} timed out`));}},30000);if(timer.unref)timer.unref();});}
const evaluate=async expression=>{const result=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);return result.result?.value;};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
await Promise.all([send("Page.enable"),send("Runtime.enable"),send("Network.enable"),send("Performance.enable")]);
await send("Page.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
const roster=[["project-manager","Rudeus","project-manager.glb","west-01"],["software-engineer","Tony Stark","software-engineer.glb","west-02"],["security-engineer","Jarvis","security-engineer.glb","west-03"],["ui-ux-designer","Elon Musk","ui-ux-designer.glb","east-01"],["tester","Edith","tester.glb","east-02"],["ai-engineer","Friday","ai-engineer.glb","east-03"]].map(([roleId,name,model,workstationId],index)=>({id:`benchmark-${index+1}`,roleId,name,modelPath:`/models/agents/${model}`,workstationId,createdAt:new Date(0).toISOString(),lifecycleStatus:"Available",executionStatus:"disconnected"}));
await send("Page.addScriptToEvaluateOnNewDocument",{source:`localStorage.setItem('artificial-office-agents:v1',${JSON.stringify(JSON.stringify({version:1,agents:roster}))})`});
await send("Page.navigate",{url:origin});await wait(12000);
await evaluate(`(()=>[...document.querySelectorAll('button')].find(item=>item.textContent.includes('Show performance'))?.click())()`);
const select=async(selector,value)=>evaluate(`(()=>{const element=document.querySelector(${JSON.stringify(selector)});const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;setter.call(element,${JSON.stringify(String(value))});element.dispatchEvent(new Event('change',{bubbles:true}));return element.value})()`);
const sample=async()=>evaluate(`(async()=>{const canvas=document.querySelector('canvas');let node=canvas[Object.keys(canvas).find(name=>name.startsWith('__reactFiber$'))],state;for(;node;node=node.return)for(let hook=node.memoizedState;hook;hook=hook.next){const current=hook.memoizedState?.current;if(current?.gl?.info&&current.scene&&current.camera){state=current;break}}if(!state)throw new Error('Could not discover R3F renderer');const renderer=state.gl,frames=[],start=performance.now();let previousFrame=renderer.info.render.frame;await new Promise(resolve=>{function poll(now){const frame=renderer.info.render.frame;if(frame!==previousFrame){frames.push(now);previousFrame=frame}if(now-start>=${sampleMs})resolve();else requestAnimationFrame(poll)}requestAnimationFrame(poll)});const intervals=frames.slice(1).map((time,index)=>time-frames[index]).sort((a,b)=>a-b),at=q=>intervals[Math.floor((intervals.length-1)*q)]??null,context=renderer.getContext(),debug=context.getExtension('WEBGL_debug_renderer_info'),frameTimeP99=at(.99);return{seconds:(performance.now()-start)/1000,renderedFrames:frames.length,averageFps:frames.length/((performance.now()-start)/1000),onePercentLowFps:frameTimeP99?1000/frameTimeP99:null,frameTimeP50:at(.5),frameTimeP95:at(.95),frameTimeP99,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,dpr:renderer.getPixelRatio(),shadows:renderer.shadowMap.enabled,shadowType:renderer.shadowMap.type,webglRenderer:debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):context.getParameter(context.RENDERER),heapMB:performance.memory?performance.memory.usedJSHeapSize/1024/1024:null}})()`);
const presets=[];
for(const [quality,fps] of allPresets.filter(([name])=>selected.has(name))){
 await select("#quality",quality);await select("#fps-limit",fps);await wait(warmupMs);
 const persisted=await evaluate(`({quality:localStorage.getItem('artificial-office-quality'),fpsLimit:Number(localStorage.getItem('artificial-office-fps-limit'))})`);
 if(persisted.quality!==quality||persisted.fpsLimit!==fps)throw new Error(`Graphics preferences were not persisted: ${JSON.stringify(persisted)}`);
 const samples=[];for(let round=1;round<=rounds;round++){const value=await sample();samples.push(value);console.log(JSON.stringify({quality,targetFps:fps,round,...value}));}
 presets.push({quality,targetFps:fps,persisted,medianFps:samples.map(value=>value.averageFps).sort((a,b)=>a-b)[Math.floor((samples.length-1)/2)],samples});
}
const frameLimits=[];
if(process.env.OFFICE_FRAME_LIMITS!=="false"){
 await select("#quality","performance");await wait(warmupMs);
 for(const fps of [30,45,60,0]){await select("#fps-limit",fps);await wait(warmupMs);frameLimits.push({quality:"performance",targetFps:fps===0?"unlimited":fps,...await sample()});console.log(JSON.stringify(frameLimits.at(-1)));}
 await select("#quality","low");await select("#fps-limit",30);
}
const result={environment:{browser:(await fetch(`${base}/json/version`).then(response=>response.json())).Browser,renderer:"AMD Radeon integrated GPU via ANGLE/D3D11",build:origin.endsWith(":3001")?"production":"development",viewport:"1366x768 CSS pixels; DPR 1; six agents; seeded isolated browser profile",warmupMs,sampleMs,rounds},presets,frameLimits,errors,warnings};
await fs.writeFile(path.join(output,"preset-performance-benchmark.json"),JSON.stringify(result,null,2));
ws.close();await fetch(`${base}/json/close/${target.id}`).catch(()=>{});
console.log(JSON.stringify({artifact:path.join(output,"preset-performance-benchmark.json"),presets:presets.map(({quality,targetFps,medianFps,samples})=>({quality,targetFps,medianFps,samples:samples.map(({averageFps,frameTimeP95,drawCalls,triangles,dpr,shadows})=>({averageFps,frameTimeP95,drawCalls,triangles,dpr,shadows}))})),frameLimits,errors,warnings},null,2));
