import fs from "node:fs/promises";
import path from "node:path";

const base = process.env.OFFICE_CDP ?? "http://127.0.0.1:9223";
const origin = process.env.OFFICE_URL ?? "http://localhost:3000";
const output = process.env.OFFICE_ARTIFACTS ?? ".codex/pstack/runs/2026-12-14-office/artifacts";
const rounds = Number(process.env.OFFICE_SAMPLE_ROUNDS ?? 5);
const commandTimeout = Number(process.env.OFFICE_CDP_TIMEOUT_MS ?? 60000);
const sampleMs = Number(process.env.OFFICE_SAMPLE_MS ?? 5000);
const warmupMs = Number(process.env.OFFICE_WARMUP_MS ?? 2000);
await fs.mkdir(output, { recursive: true });

const targetResponse = await fetch(`${base}/json/new?about:blank`, { method: "PUT" });
if (!targetResponse.ok) throw new Error(`Could not create Chrome tab: ${targetResponse.status} ${await targetResponse.text()}`);
const target = await targetResponse.json();
let id = 0;
const pending = new Map();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); });
const events = { errors: [], warnings: [], failedRequests: [], responses: [] };
const requestUrls = new Map();
ws.addEventListener("message", ({ data }) => {
  const item = JSON.parse(data);
  if (item.id) {
    const slot = pending.get(item.id);
    if (!slot) return;
    pending.delete(item.id);
    if (item.error) slot.reject(new Error(`${slot.method}: ${item.error.message}`));
    else slot.resolve(item.result);
    return;
  }
  if (item.method === "Runtime.exceptionThrown") events.errors.push({ message:item.params.exceptionDetails.text, stack:item.params.exceptionDetails.stackTrace?.callFrames.slice(0,5).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Runtime.consoleAPICalled" && item.params.type === "error") events.errors.push({ message:item.params.args.map((arg) => arg.value ?? arg.description).join(" "), stack:item.params.stackTrace?.callFrames.slice(0,5).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Runtime.consoleAPICalled" && item.params.type === "warning") events.warnings.push({ message:item.params.args.map((arg) => arg.value ?? arg.description).join(" "), stack:item.params.stackTrace?.callFrames.slice(0,3).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Network.requestWillBeSent") requestUrls.set(item.params.requestId, item.params.request.url);
  if (item.method === "Network.loadingFailed") events.failedRequests.push({ url: requestUrls.get(item.params.requestId) ?? item.params.requestId, error: item.params.errorText });
  if (item.method === "Network.responseReceived" && item.params.response.status >= 400) events.responses.push({ url: item.params.response.url, status: item.params.response.status });
});

function send(method, params = {}) {
  const requestId = ++id;
  return new Promise((resolve, reject) => {
    pending.set(requestId, { resolve, reject, method });
    ws.send(JSON.stringify({ id: requestId, method, params }));
    const timer = setTimeout(() => { if (pending.has(requestId)) { pending.delete(requestId); reject(new Error(`${method} timed out`)); } }, commandTimeout);
    if (timer.unref) timer.unref();
  });
}
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result?.value;
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable"), send("Performance.enable")]);
await send("Network.setCacheDisabled", { cacheDisabled: false });
await send("Page.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
if (!target.url.startsWith(origin)) {
  await send("Page.navigate", { url: origin });
  await wait(12000);
}
console.log("loaded initial page");
if (process.env.OFFICE_SEED_SIX === "1") {
  const existing = await evaluate(`JSON.parse(localStorage.getItem('artificial-office-agents:v1')||'{"agents":[]}').agents`);
  if (existing.length === 6 && existing.some((agent) => agent.roleId === "ai-engineer")) {
    console.log("reusing the isolated six-agent roster");
  } else {
  const roster = [
    ["project-manager", "Rudeus", "project-manager.glb", "west-01"],
    ["software-engineer", "Tony Stark", "software-engineer.glb", "west-02"],
    ["security-engineer", "Jarvis", "security-engineer.glb", "west-03"],
    ["ui-ux-designer", "Elon Musk", "ui-ux-designer.glb", "east-01"],
    ["tester", "Edith", "tester.glb", "east-02"],
    ["ai-engineer", "Friday", "ai-engineer.glb", "east-03"],
  ].map(([roleId, name, model, workstationId], index) => ({ id: `benchmark-${index + 1}`, roleId, name, modelPath: `/models/agents/${model}`, workstationId, createdAt: new Date(0).toISOString(), lifecycleStatus: "Available", executionStatus: "disconnected" }));
  await evaluate(`localStorage.setItem('artificial-office-agents:v1', ${JSON.stringify(JSON.stringify({ version: 1, agents: roster }))}); true`);
  await send("Page.reload", { ignoreCache: true });
  await wait(12000);
  console.log("loaded six-agent profile");
  }
}

const discover = await evaluate(`(() => {
  const canvas = document.querySelector('canvas');
  const fiberKey = canvas && Object.keys(canvas).find(key => key.startsWith('__reactFiber$'));
  let fiber = fiberKey && canvas[fiberKey];
  let canvasImpl;
  for (let node=fiber; node; node=node.return) if (node.type?.name === 'CanvasImpl') canvasImpl=node;
  let rootState;
  for (let hook=canvasImpl?.memoizedState; hook; hook=hook.next) {
    const current=hook.memoizedState?.current;
    if (current?.gl?.info && current.scene && current.camera) rootState=current;
  }
  const gl = rootState?.gl;
  const objects = { meshes:0, instancedMeshes:0, skinnedMeshes:0, lights:0, uniqueMaterials:0, vertices:0, triangles:0 };
  const materials = new Set();
  rootState?.scene.traverse((object) => {
    if (object.isMesh) {
      objects.meshes++;
      if (object.isInstancedMesh) objects.instancedMeshes++;
      if (object.isSkinnedMesh) objects.skinnedMeshes++;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material.uuid);
      const geometry=object.geometry;
      objects.vertices += geometry?.attributes?.position?.count ?? 0;
      const elements=geometry?.index?.count ?? geometry?.attributes?.position?.count ?? 0;
      objects.triangles += Math.floor(elements/3) * (object.isInstancedMesh ? object.count : 1);
    }
    if (object.isLight) objects.lights++;
  });
  objects.uniqueMaterials=materials.size;
  const context=gl?.getContext();
  const debug=context?.getExtension('WEBGL_debug_renderer_info');
  return {
    r3fFound:!!rootState,
    canvas:{width:canvas?.width,height:canvas?.height,cssWidth:canvas?.clientWidth,cssHeight:canvas?.clientHeight,dpr:gl?.getPixelRatio()},
    webgl:{version:context?.getParameter(context.VERSION),vendor:context?.getParameter(context.VENDOR),renderer:debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):context?.getParameter(context.RENDERER),attributes:context?.getContextAttributes()},
    renderer:{shadowEnabled:gl?.shadowMap.enabled,shadowType:gl?.shadowMap.type,shadowMapSize:gl?.shadowMap.map?{width:gl.shadowMap.map.width,height:gl.shadowMap.map.height}:null,outputColorSpace:gl?.outputColorSpace,toneMapping:gl?.toneMapping,info:{...gl?.info.render,memory:{...gl?.info.memory}}},
    scene:objects,agentCount:JSON.parse(localStorage.getItem('artificial-office-agents:v1')||'{"agents":[]}').agents.length
  };
})()`);
if (!discover.r3fFound) throw new Error("React Three Fiber renderer state was not reachable for profiling.");
console.log(JSON.stringify({ stage:"renderer-discovered", scene:discover.scene, agentCount:discover.agentCount, dpr:discover.canvas.dpr }));

const modes = ["low", "performance", "medium", "high", "auto"];
const samples = [];
for (let round=0; round<rounds; round++) {
  const sequence = round % 2 === 0 ? modes : [...modes].reverse();
  for (const quality of sequence) {
    await evaluate(`(() => { const select=document.querySelector('#quality'); const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set; set.call(select,${JSON.stringify(quality)}); select.dispatchEvent(new Event('change',{bubbles:true})); return true; })()`);
    await wait(warmupMs);
    const before = Object.fromEntries((await send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
    const measurement = await evaluate(`(async () => {
      const times=[]; const start=performance.now(); let previous;
      await new Promise(resolve=>{function frame(now){if(previous!==undefined)times.push(now-previous);previous=now;if(now-start>=${sampleMs})resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)});
      const sorted=[...times].sort((a,b)=>a-b); const percentile=p=>sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*p))];
      const canvas=document.querySelector('canvas'); const key=canvas&&Object.keys(canvas).find(k=>k.startsWith('__reactFiber$')); let node=key&&canvas[key],ci;for(;node;node=node.return)if(node.type?.name==='CanvasImpl')ci=node;
      let state;for(let hook=ci?.memoizedState;hook;hook=hook.next){const current=hook.memoizedState?.current;if(current?.gl?.info&&current.scene&&current.camera)state=current}
      const gl=state?.gl,context=gl?.getContext(),debug=context?.getExtension('WEBGL_debug_renderer_info');
      const heap=performance.memory?.usedJSHeapSize;
      return {frames:times.length,seconds:${sampleMs}/1000,averageFps:times.length/(${sampleMs}/1000),frameTimeP50:percentile(.5),frameTimeP95:percentile(.95),frameTimeMax:sorted.at(-1),renderer:{dpr:gl?.getPixelRatio(),calls:gl?.info.render.calls,triangles:gl?.info.render.triangles,geometries:gl?.info.memory.geometries,textures:gl?.info.memory.textures,shadowEnabled:gl?.shadowMap.enabled,toneMapping:gl?.toneMapping},jsHeapMB:heap===undefined?null:heap/1024/1024,gpuRenderer:debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):null};
    })()`);
    const after = Object.fromEntries((await send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
    samples.push({ round:round+1,quality,...measurement,mainThreadTaskMs:((after.TaskDuration??0)-(before.TaskDuration??0))*1000,scriptMs:((after.ScriptDuration??0)-(before.ScriptDuration??0))*1000,processCpuMs:((after.ProcessTime??0)-(before.ProcessTime??0))*1000 });
    console.log(JSON.stringify(samples.at(-1)));
  }
}

const aggregate = Object.fromEntries(modes.map((quality) => {
  const group=samples.filter((sample)=>sample.quality===quality).map((sample)=>sample.averageFps).sort((a,b)=>a-b);
  const median=group[Math.floor(group.length/2)];
  return [quality,{n:group.length,medianFps:median,minFps:group[0],maxFps:group.at(-1),allFps:group}];
}));
const profile = process.env.OFFICE_SEED_SIX === "1" ? "six-agents" : "default-registry";
const result={environment:{browser:(await fetch(`${base}/json/version`).then(r=>r.json())).Browser,origin,viewport:"1366x768 CSS px, DPR 1",build:"development",profile,rounds,sampleMs,warmupMs},discover,samples,aggregate,events};
await fs.writeFile(path.join(output,`dev-performance-${profile}.json`),JSON.stringify(result,null,2));
ws.close();
await fetch(`${base}/json/close/${target.id}`).catch(() => {});
console.log(JSON.stringify({environment:result.environment,discover,aggregate,events,artifact:path.join(output,`dev-performance-${profile}.json`)},null,2));
