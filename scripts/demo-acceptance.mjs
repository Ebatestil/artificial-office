import assert from "node:assert/strict";

const cdp = process.env.OFFICE_CDP ?? "http://127.0.0.1:9222";
const origin = process.env.OFFICE_URL ?? "http://127.0.0.1:3000";
const response = await fetch(`${cdp}/json/new?about:blank`, { method: "PUT" });
if (!response.ok) throw new Error("Start Chrome with remote debugging enabled before running the demo acceptance check.");
const target = await response.json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
let sequence = 0;
const pending = new Map();
const apiRequests = [];
const errors = [];
socket.addEventListener("message", message => {
  const event = JSON.parse(message.data);
  if (event.id) {
    const task = pending.get(event.id);
    if (!task) return;
    pending.delete(event.id);
    clearTimeout(task.timer);
    if (event.error) task.reject(new Error(JSON.stringify(event.error)));
    else task.resolve(event.result);
  }
  if (event.method === "Network.requestWillBeSent" && new URL(event.params.request.url).pathname.startsWith("/api/")) apiRequests.push(event.params.request.url);
  if (event.method === "Runtime.exceptionThrown") errors.push(event.params.exceptionDetails.text);
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 15000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(expression) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (await evaluate(expression)) return;
    await wait(200);
  }
  throw new Error(`Demo UI did not reach the expected state: ${expression}`);
}
async function click(text) {
  const found = await evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(item => item.textContent.includes(${JSON.stringify(text)})); button?.click(); return !!button; })()`);
  assert.equal(found, true, `Expected visible demo control: ${text}`);
}
try {
  await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable")]);
  await send("Page.navigate", { url: `${origin}/demo` });
  await until(`document.querySelector('[data-demo-step="welcome"]') !== null`);
  const storageBefore = await evaluate("JSON.stringify(Object.entries(localStorage).sort())");
  assert.equal(await evaluate("document.body.innerText.includes('no tokens used')"), true);
  await click("Send flower shop brief");
  await until(`document.querySelector('[data-demo-step="brief"]') !== null`);
  await click("Pause demo");
  await wait(10500);
  assert.equal(await evaluate(`document.querySelector('[data-demo-step]')?.dataset.demoStep`), "brief");
  await click("Next step");
  await until(`document.querySelector('[data-demo-step="meeting"]') !== null`);
  await click("Resume demo");
  await click("Hide details");
  assert.equal(await evaluate(`document.querySelector('[aria-label="Demo conversation and worker progress"]') === null`), true);
  await click("Show details");
  await click("Pause demo");
  for (const stage of ["design", "build", "review", "report", "complete"]) {
    await click("Next step");
    await until(`document.querySelector('[data-demo-step="${stage}"]') !== null`);
  }
  await click("Open flower shop preview");
  await until(`document.querySelector('dialog[open] iframe') !== null`);
  assert.equal(await evaluate(`document.querySelector('iframe').getAttribute('sandbox')`), "");
  assert.equal(await evaluate(`document.querySelector('iframe').srcdoc.includes("default-src 'none'")`), true);
  await click("Close preview");
  await click("Replay");
  await until(`document.querySelector('[data-demo-step="welcome"]') !== null`);
  assert.equal(await evaluate("JSON.stringify(Object.entries(localStorage).sort())"), storageBefore, "Demo must not write local storage");
  assert.deepEqual(apiRequests, [], "Demo must not contact API routes, including the local runner");
  assert.deepEqual(errors, [], "Demo must not throw browser exceptions");
  console.log(JSON.stringify({ passed: true, stages: 8, apiRequests: apiRequests.length, localStorageUnchanged: true, sandboxedPreview: true, pauseAndReplay: true }, null, 2));
} finally {
  socket.close();
  await fetch(`${cdp}/json/close/${target.id}`).catch(() => {});
}
