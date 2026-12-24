import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

async function proxy(request: Request, parts: string[]) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const incoming = new URL(request.url);
  const allowedOrigins = ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3100", "http://127.0.0.1:3100"];
  if (!allowedOrigins.includes(incoming.origin)) return new Response(null, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin && !allowedOrigins.includes(origin)) return new Response(null, { status: 403 });
  if (parts[0] !== "api" || !["status", "models", "tasks", "projects", "chat", "hub"].includes(parts[1]) || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return new Response(null, { status: 404 });
  if (request.method === "POST" && !origin) return new Response(null, { status: 403 });
  try {
    const id = createHash("sha256").update(path.resolve(process.cwd())).digest("hex").slice(0, 16);
    const pairing = JSON.parse(await readFile(path.join(os.tmpdir(), `artificial-office-runner-${id}.json`), "utf8")) as { token: string; port: number };
    if (!/^[a-f0-9]{64}$/.test(pairing.token) || !Number.isInteger(pairing.port)) throw new Error("Invalid pairing file");
    const target = `http://127.0.0.1:${pairing.port}/${parts.join("/")}${incoming.search}`;
    const response = await fetch(target, {
      method: request.method,
      headers: { Origin: incoming.origin, Authorization: `Bearer ${pairing.token}`, ...(request.method === "POST" ? { "Content-Type": "application/json" } : {}) },
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(parts.includes("pick") ? 185000 : 15000),
    });
    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Local runner is unavailable." }, { status: 503 });
  }
}

type Context = { params: Promise<{ path: string[] }> };
export async function GET(request: Request, context: Context) { return proxy(request, (await context.params).path); }
export async function POST(request: Request, context: Context) { return proxy(request, (await context.params).path); }
