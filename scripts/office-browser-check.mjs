import fs from "node:fs/promises";
import path from "node:path";

const base = process.env.OFFICE_CDP ?? "http://127.0.0.1:9222";
const origin = process.env.OFFICE_URL ?? "http://localhost:3000";
const output = process.env.OFFICE_ARTIFACTS ?? ".codex/pstack/runs/2026-12-14-office/artifacts";
await fs.mkdir(output, { recursive: true });

let target;
if (process.env.OFFICE_TARGET_ID) {
  const targets = await fetch(`${base}/json/list`).then((r) => r.json());
  target = targets.find((item) => item.id === process.env.OFFICE_TARGET_ID);
  if (!target) throw new Error(`Chrome target not found: ${process.env.OFFICE_TARGET_ID}`);
} else {
  const targetResponse = await fetch(`${base}/json/new?about:blank`, { method: "PUT" });
  if (!targetResponse.ok) throw new Error(`Could not create Chrome tab: ${targetResponse.status} ${await targetResponse.text()}`);
  target = await targetResponse.json();
}

let nextId = 0;
const pending = new Map();
const events = { errors: [], warnings: [], failedRequests: [], responses: [], requests: [] };
const requestUrls = new Map();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
ws.addEventListener("message", (message) => {
  const item = JSON.parse(message.data);
  if (item.id) {
    const slot = pending.get(item.id);
    if (!slot) return;
    pending.delete(item.id);
    if (item.error) slot.reject(new Error(`${slot.method}: ${item.error.message}`));
    else slot.resolve(item.result);
    return;
  }
  if (item.method === "Runtime.exceptionThrown") events.errors.push({ message:item.params.exceptionDetails.text, stack:item.params.exceptionDetails.stackTrace?.callFrames.slice(0,7).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Log.entryAdded" && item.params.entry.level === "error") events.errors.push({ message:item.params.entry.text, stack:item.params.entry.url ? [`${item.params.entry.url}:${item.params.entry.lineNumber}`] : [] });
  if (item.method === "Runtime.consoleAPICalled" && item.params.type === "error") events.errors.push({ message:item.params.args.map((arg) => arg.value ?? arg.description).join(" "), stack:item.params.stackTrace?.callFrames.slice(0,7).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Runtime.consoleAPICalled" && item.params.type === "warning") events.warnings.push({ message:item.params.args.map((arg) => arg.value ?? arg.description).join(" "), stack:item.params.stackTrace?.callFrames.slice(0,4).map((frame)=>`${frame.functionName}@${frame.url}:${frame.lineNumber+1}:${frame.columnNumber+1}`) });
  if (item.method === "Network.requestWillBeSent") { requestUrls.set(item.params.requestId, item.params.request.url); events.requests.push(item.params.request.url); }
  if (item.method === "Network.loadingFailed") events.failedRequests.push({ url: requestUrls.get(item.params.requestId) ?? item.params.requestId, error: item.params.errorText });
  if (item.method === "Network.responseReceived" && item.params.response.status >= 400) events.responses.push({ url: item.params.response.url, status: item.params.response.status });
});

function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error(`${method} timed out`)); }
    }, 15000).unref?.();
  });
}
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result?.value;
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screenshot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  await fs.writeFile(path.join(output, name), Buffer.from(data, "base64"));
};

await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable"), send("Log.enable"), send("Performance.enable")]);
await send("Network.setCacheDisabled", { cacheDisabled: true });
if (!target.url.startsWith(origin)) {
  await send("Page.navigate", { url: origin });
  await wait(12000);
}

const initial = await evaluate(`(() => {
  const canvas = document.querySelector('canvas');
  let context = null;
  try { context = canvas?.getContext('webgl2') || canvas?.getContext('webgl'); } catch {}
  const gl = context;
  const debug = gl?.getExtension('WEBGL_debug_renderer_info');
  return {
    title: document.title,
    readyState: document.readyState,
    bodyText: document.body.innerText.slice(0, 2500),
    canvas: canvas ? { width: canvas.width, height: canvas.height, cssWidth: getComputedStyle(canvas).width, cssHeight: getComputedStyle(canvas).height, clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight, keys: Object.keys(canvas) } : null,
    webgl: gl ? { version: gl.getParameter(gl.VERSION), vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER), unmaskedVendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null, unmaskedRenderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null, maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) } : null,
    headings: [...document.querySelectorAll('h1,h2,h3')].map((el) => ({ text: el.innerText, fontSize: getComputedStyle(el).fontSize })),
    buttons: [...document.querySelectorAll('button')].map((el) => el.innerText.trim()).filter(Boolean),
    storage: Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)])),
    fiber: (() => { const canvas = document.querySelector('canvas'); const key = canvas && Object.keys(canvas).find(k => k.startsWith('__reactFiber$')); let node = key && canvas[key]; const chain = []; for (let i=0; node && i<18; i++, node=node.return) { const type=node.type; chain.push({name:typeof type==='function'?type.displayName||type.name:String(type), stateNode:node.stateNode?.constructor?.name, props:Object.keys(node.memoizedProps||{}).slice(0,8), ref:!!node.ref}); } return chain; })(),
    fonts: [...document.querySelectorAll('body, .hud-header h1, .hud-panel, .playground-panel')].map((el) => ({ className: el.className, fontSize: getComputedStyle(el).fontSize, lineHeight: getComputedStyle(el).lineHeight, color: getComputedStyle(el).color }))
  };
})()`);

const viewportResults = [];
for (const [width, height] of [[1366, 768], [1536, 864], [1920, 1080], [2560, 1440]]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await wait(2500);
  await screenshot(`office-${width}x${height}.png`);
  const layout = await evaluate(`(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, canvas: [...document.querySelectorAll('canvas')].map(c => ({width:c.width,height:c.height,clientWidth:c.clientWidth,clientHeight:c.clientHeight})), visibleText: document.body.innerText.slice(0,1000) }))()`);
  viewportResults.push({ ...layout, screenshot: `office-${width}x${height}.png` });
}

const protocolMetrics = await send("Performance.getMetrics");
const report = { target: { id: target.id, url: target.url }, initial, viewportResults, events, protocolMetrics: protocolMetrics.metrics };
await fs.writeFile(path.join(output, "browser-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
ws.close();
await fetch(`${base}/json/close/${target.id}`).catch(() => {});
