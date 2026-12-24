import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const executable = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const profile = join(tmpdir(), `artificial-office-cdp-${randomUUID()}`);
const port = Number(process.env.OFFICE_CDP_PORT ?? 9223);
const child = spawn(executable, [
  `--remote-debugging-port=${port}`,
  "--remote-allow-origins=*",
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "--no-default-browser-check",
  process.env.OFFICE_URL ?? "http://localhost:3000",
], { detached: true, stdio: "ignore" });
child.unref();
console.log(JSON.stringify({ pid: child.pid, profile, port }));
