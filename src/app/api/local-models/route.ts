export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  try {
    const response = await fetch("http://127.0.0.1:4179/api/models", {
      headers: { Origin: "http://localhost:3000" },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return Response.json({ models: [] }, { status: 503 });
    return Response.json(await response.json());
  } catch {
    return Response.json({ models: [] }, { status: 503 });
  }
}
