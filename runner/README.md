# Local Codex runner

The runner is a separate Node process for local development. It is not part of the Next.js/Vercel server or browser bundle.

## Start

From the project root, use two terminals:

```powershell
npm run dev
npm run runner
```

The runner binds to `127.0.0.1:4179`, checks the saved Codex CLI login, and prints a one-process pairing token. Paste that token into an agent's workstation terminal. Keep it in the local terminal; it is not saved in browser storage. Closing the runner invalidates the token.

Only Software Engineer prompts are accepted. Each explicit Run starts one `codex exec --json` process with the canonical project root, ephemeral session state, `read-only` sandbox, and the non-interactive approval policy set to `never` (so it does not wait for a human). The explicit `read-only` sandbox remains in force; this changes prompt behavior only, not filesystem permissions. Saved CLI authentication and ordinary user configuration remain available, while runner arguments disable MCP servers and web search. The child environment is allowlisted; host browser, Node REPL, and session variables are not forwarded. MCP, search, or browser events are treated as policy violations and terminate the task. No API-key environment variables are forwarded. Other roles remain disconnected. The runner has a five-minute timeout and one active task limit.

The service rejects non-loopback clients, unknown Host values, cross-origin requests, missing pairing tokens, arbitrary workspace roots, unsupported roles, and concurrent runs. The frontend only calls `127.0.0.1` after the user enters a pairing token. Vercel deployment does not start or host this service.

Tests run with:

```powershell
npm run test:runner
```

Codex still relies on the installed CLI's OS sandbox. If Windows policy blocks its shell/file-read tools, the task reports that failure; the runner does not retry with broader permissions. Re-enable only after the approved checkpoint has been preserved and reviewed.
