# Artificial Office

A local 3D workspace where you can see your Codex assistant and its workers inside a virtual office.

Sit at your desk, tell the project manager what you want, and watch specialists work, gather around a conference table, and report back. Each project folder becomes its own office with a separate chat and six agents whose names you can customize.

Artificial Office is an independent community project, unaffiliated with OpenAI.

## Why use it?

Make your coding assistant visible while working on real projects. Keep one office for an inventory system and another for an e-commerce app. Entering an office connects the local Codex runner to that folder. Your conversations and worker names stay separate between offices.

The characters represent real local Codex executions. The project manager delegates tasks and receives actual reports. Animations illustrate their activity. The game starts its own Codex conversation. It does not embed an existing Codex desktop chat.

## Try the token-free demo

**[Try Artificial Office in your browser](https://artificial-office-demo.grand-fern-5086.chatgpt.site)**. No installation, account, API key, or tokens required.

Open `/demo` on a running Artificial Office site, or select **Try the flower shop demo** from the project hub. You can run it locally with `npm ci` and `npm run dev`, then open [http://127.0.0.1:3000/demo](http://127.0.0.1:3000/demo). The demo needs the web app only. Do not start the runner for this walkthrough; a Codex account or API key is not required.

Send the prepared flower shop brief to Rudeus. Watch him gather Friday, Jarvis, and Edith at the conference table, follow their design, build, and review steps, then meet him back at your desk for a flower shop page preview. You can orbit the office, pause, advance a step, hide the details panel, or replay.

This is a clearly labeled simulation. Messages, worker activity, and the sandboxed page preview are prepared in advance. The demo makes no AI or runner API calls, uses no tokens, and does not read project folders, connect an account, save conversations, or run Git commands. It reuses the office's 3D assets. The real project hub and office workflows remain separate.

### Host the demo

Run `npm run build:demo` to produce `out/`. Serve that directory with a static host at the domain root. Both `/` and `/demo/` open the flower shop walkthrough. The package contains the demo HTML, browser assets, and 3D models. It excludes the runner, API routes, server files, and source maps. No runtime credentials or environment variables are needed.

## Screenshots

Captured from the running app using demo projects. The worker activity shown comes from real local Codex executions. Tasks run sequentially.

### Your project office

Sit at your desk and use the angled overview to watch the office and conference area.

![Seated overview of the Website Studio demo office](docs/screenshots/office.jpg)

### Agents working

The Team activity panel shows the assigned task and current execution status.

![Friday working on a delegated landing-page task in the demo office](docs/screenshots/agents-working.jpg)

### Conference discussions

Rudeus can bring relevant workers together at the conference table during delegation.

![Rudeus, Friday, and Jarvis gathered at the conference table](docs/screenshots/conference.jpg)

## Features

- Outdoor project warp with existing-folder and new-project options.
- Folder names become office names.
- Six fixed roles with editable names per office.
- Persistent PM conversations, local model selection, and real specialist delegation.
- Conference table with automatic group invitations.
- Live worker status and task descriptions while chat is closed.
- Seated overview camera and a movable player character.
- Browser dictation and optional spoken replies where supported.
- Scoped Git tools for requested commits, pushes, and isolated worktree merges.

The six agents are the Project Manager, Software Engineer, UI/UX Designer, Tester, Security Engineer, and AI Engineer.

## Requirements

Use Node.js 22 or newer, npm, Git, and the official Codex CLI signed in with your own account. You need a browser with WebGL support. The Codex app's in-app browser is supported. Git pushes require your own saved Git authentication.

Codex models, usage limits, and charges depend on your account. The repository does not provide credentials or free model access.

Windows is the development platform used for this project. macOS and Linux picker code is included but unverified. Linux requires `zenity` for Browse. You can also paste an absolute folder path.

## Run locally

```sh
git clone https://github.com/Ebatestil/artificial-office.git
cd artificial-office
npm ci
```

Install the official Codex CLI if needed and sign in.

```sh
npm install -g @openai/codex
codex login
```

Start the game in one terminal.

```sh
npm run dev
```

Start the runner in another terminal, from the same repository folder.

```sh
npm run runner
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). In the Codex app, ask Codex to open that address in its in-app browser. Keep both processes running. Pairing is automatic through a local server route. Normally you do not need to enter an API key or copy a token. Keep any printed runner token private.

## Your first office

1. Use the outdoor warp or Project hub button.
2. Choose **Add existing project** and select its folder, or **Create new project**, select a parent folder, and enter a folder name.
3. Enter the office. Its sign uses the folder name.
4. Use the agent terminal outside the building to rename workers. Roles remain fixed.
5. Walk to the executive desk and press **F** to sit. Press **E** or use the talk button to summon the manager.
6. Send a request. Chat closes after acceptance so you can watch the workers and Team activity panel.

Browse opens a desktop dialog. Choose or cancel there. Adding an existing folder registers it in the hub. Creating a project creates a new folder. Git operations require a Git repository.

Try this request first:

> Confirm the full project folder you are working in. Ask the software engineer to create office-test.txt containing Hello from this office. Have the tester verify it, then report the actual path and result. Do not modify existing files, commit, push, or merge.

For collaboration, ask the designer to propose a small page, the software engineer to build it, and the tester to review it. Rudeus can invite relevant workers to the conference room. Tasks run sequentially in the shared folder.

For Git, specify the changes to commit and the target branch. Authentication, conflicts, and branch protections can prevent completion. Git tool commits disable hooks and signing. Verify returned results and inspect files before publishing important changes.

## Controls

| Control | Action |
| --- | --- |
| W, A, S, D | Move |
| Shift | Run |
| Click and move mouse | Look around |
| Mouse wheel | Zoom during normal movement |
| Escape | Release pointer or close conversation |
| F | Sit or stand near your desk |
| E | Interact with nearby terminal/warp, or summon the manager while seated |

Controls and Team activity panels can be collapsed.

## Data, permissions, and limitations

Project registrations and saved Codex chat references/messages live in `~/.artificial-office/`. Worker names are saved per office in your browser's local storage. Project files stay in the selected folder.

The authenticated runner binds to loopback. Its game proxy is available in local development. Run this on your own computer and keep it off public network interfaces. It uses your Codex account, filesystem access, and saved Git authentication.

Normal PM commands use the Codex workspace sandbox. Dedicated host Git tools can perform supported repository operations outside that shell sandbox. Specialist permissions depend on their role. See [runner/README.md](runner/README.md).

Only one office executes work at a time. Finish or stop a request before switching. Work is sequential, and meeting animations do not represent simultaneous model conversations. Hosted web deployments cannot use this runner to access your computer's folders. Browser microphone/voice support varies. Some development labels and character behavior are still being refined.

## Development and contributions

The frontend uses Next.js, React Three Fiber, Drei, and Three.js. A Node.js runner starts Codex executions and exposes project, Git, and delegation tools.

```sh
npx tsc --noEmit
npm run lint
npm run test:runner
npm run build
```

Read [AGENTS.md](AGENTS.md) before editing Next.js code. Installed API documentation is in `node_modules/next/dist/docs/`.

Contributions and issue reports are welcome. Include your operating system, Node/Codex versions, and reproduction steps. Remove tokens, private paths, project contents, and chat messages from shared logs.

### Verify demo isolation in a browser

With the app running and Chrome's local debugging endpoint available (the existing `scripts/start-office-chrome.mjs` helper starts it on port 9222), run `npm run test:demo`. The check opens `/demo`, sends the brief, exercises pause, stage changes, the sample preview, and replay, then asserts that no `/api` requests or local-storage writes occurred. Set `OFFICE_URL` or `OFFICE_CDP` to use different local addresses.

## License

Released under the [MIT License](LICENSE). Third-party dependencies retain their own licenses.
