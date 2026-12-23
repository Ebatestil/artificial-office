# Local Codex runner

The runner is a separate Node process for local development. It is not part of the Next.js/Vercel server or browser bundle.

The Project Manager conversation uses a persistent Codex CLI thread. It can create and edit files inside this workspace when you ask. Later messages resume the same thread, so follow-up questions have context. The visual Project Manager represents this local Codex conversation; it is separate from the Codex app chat that built the game. The older specialist task API remains read-only.

## Start

PM chat includes the local `office_git.repository_git` MCP tool. It runs fixed Git operations in this repository using the host's saved Git credentials, allowing explicit owner requests to stage selected files, commit, fetch, push, switch branches, and merge. It does not accept arbitrary command arguments, force pushes, resets, or repository paths. Ordinary Codex shell commands retain their workspace sandbox. Only this MCP server is enabled for PM chat, with tool approval configured for unattended game requests; specialist tasks still disable MCP.

Merges and branch switches require a clean working tree. Conflicting merges are aborted. Commit hooks and commit signing are disabled for tool-created commits; repositories requiring signed commits will need another workflow. A push still requires working network access and saved authentication, and repository branch protections remain enforced. Ask for the commit hash and remote result when testing. No changes are committed merely by starting the runner.

From the project root, use two terminals:

```powershell
npm run dev
npm run runner
```

The runner binds to `127.0.0.1:4179` and checks the saved Codex CLI login. In local development, the game connects through a same-origin Next.js route that reads the runner's temporary pairing file on the server. The token is not sent to the browser. The runner still prints it for manual troubleshooting; closing the runner invalidates it.

All six registered roles accept explicit read-only tasks. Each Run starts one `codex exec --json` process with the canonical project root, ephemeral session state, `read-only` sandbox, and the non-interactive approval policy set to `never` (so it does not wait for a human). The explicit `read-only` sandbox remains in force; this changes prompt behavior only, not filesystem permissions. Saved CLI authentication and ordinary user configuration remain available, while runner arguments disable MCP servers and web search. The child environment is allowlisted; host browser, Node REPL, and session variables are not forwarded. MCP, search, or browser events are treated as policy violations and terminate the task. No API-key environment variables are forwarded. The runner has a five-minute timeout and one active task limit.

The service rejects non-loopback clients, unknown Host values, cross-origin requests, missing pairing tokens, arbitrary workspace roots, unsupported roles, and concurrent runs. The game proxy is available only in local development on loopback. Vercel deployment does not start or host this service.

Tests run with:

```powershell
npm run test:runner
```

Codex still relies on the installed CLI's OS sandbox. If Windows policy blocks its shell/file-read tools, the task reports that failure; the runner does not retry with broader permissions. Re-enable only after the approved checkpoint has been preserved and reviewed.

PM chat also exposes `delegate_worker` for the registered team sent by the game. Rudeus chooses a specialist, waits for its real Codex execution report, and then continues the same conversation. Software, design, and AI workers can edit workspace files; tester and security workers inspect and verify with a read-only sandbox. Workers have no MCP/Git mutation tools. Execution is sequential, uses the PM model, and publishes TaskStarted/TaskCompleted/TaskFailed events and worker state through chat polling. Stop request stops both PM and worker processes.
