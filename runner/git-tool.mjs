import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const exec = promisify(execFile);
export function createGitTool(workspace) {
  const run = async (args) => {
    const { stdout, stderr } = await exec('git', ['-c', 'core.hooksPath=', '-c', 'commit.gpgsign=false', ...args], { cwd: workspace, windowsHide: true, timeout: 90000, maxBuffer: 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
    return (stdout + stderr).trim();
  };
  const ref = (value) => { if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(value) || value.includes('..')) throw Error('Invalid branch or remote name.'); return value; };
  return async ({ action, files, message, branch, remote = 'origin' }) => {
    const root = await realpath(workspace);
    if (await realpath((await run(['rev-parse', '--show-toplevel'])).trim()) !== root) throw Error('Git tool is limited to this repository.');
    if (action === 'status') return run(['status', '--short', '--branch']);
    if (action === 'branches') return run(['branch', '-avv']);
    if (action === 'diff') return run(['diff', '--stat', 'HEAD']);
    if (action === 'stage') {
      if (!Array.isArray(files) || !files.length || files.length > 100) throw Error('Provide explicit repository-relative file paths.');
      for (const file of files) {
        if (typeof file !== 'string' || !file || path.isAbsolute(file) || file.includes('\\') || file.includes(':') || file.split('/').some(p => p === '..' || p === '.git') || file.startsWith('-')) throw Error('Invalid file path.');
      }
      return run(['--literal-pathspecs', 'add', '--', ...files]);
    }
    if (action === 'commit') {
      if (typeof message !== 'string' || !message.trim() || message.length > 2000) throw Error('Provide a commit message.');
      await run(['commit', '-m', message]);
      return run(['log', '-1', '--format=%H %s']);
    }
    if (action === 'fetch') return run(['fetch', ref(remote)]);
    if (action === 'push') {
      const current = await run(['symbolic-ref', '--short', 'HEAD']);
      const target = ref(branch || current);
      await run(['push', ref(remote), `HEAD:refs/heads/${target}`]);
      return `Pushed ${await run(['rev-parse', 'HEAD'])} to ${remote}/${target}.\n${await run(['ls-remote', ref(remote), `refs/heads/${target}`])}`;
    }
    if (action === 'checkout' || action === 'merge') {
      if (await run(['status', '--porcelain'])) throw Error('Commit or resolve working tree changes before switching or merging branches.');
      if (action === 'checkout') return run(['switch', ref(branch)]);
      try { await run(['merge', '--no-edit', ref(branch)]); }
      catch (error) { try { await run(['merge', '--abort']); } catch {} throw error; }
      return `Merged. HEAD ${await run(['rev-parse', 'HEAD'])}`;
    }
    throw Error('Unsupported Git action.');
  };
}

export const gitToolDefinition = { name: 'repository_git', description: 'Git operations in the Artificial Office repository. Mutations only when explicitly requested by the owner in chat. Inspect status and scope first; stage explicit files, commit, fetch, push, checkout, or merge. Merge requires a clean tree and a branch to merge into the current branch. Conflicts abort the merge. No force push, reset, delete, arbitrary commands, or credential reads. Return actual results; do not claim success after errors.', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['status','branches','diff','stage','commit','fetch','push','checkout','merge'] }, files: { type: 'array', items: { type: 'string' } }, message: { type: 'string' }, branch: { type: 'string' }, remote: { type: 'string' } }, required: ['action'], additionalProperties: false } };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const call = createGitTool(await realpath(process.argv[2]));
  let queue = Promise.resolve();
  const lines = readline.createInterface({ input: process.stdin });
  lines.on('line', line => { queue = queue.then(async () => {
    let request; try { request = JSON.parse(line); } catch { return; }
    if (request.id === undefined) return;
    let result;
    if (request.method === 'initialize') result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'artificial-office-git', version: '1.0.0' } };
    else if (request.method === 'tools/list') result = { tools: [gitToolDefinition, ...(process.env.OFFICE_WORKER_URL ? [{ name: 'delegate_worker', description: 'Delegate a concrete task to a registered specialist and wait for their actual report. Use sequentially; shared workspace.', inputSchema: { type: 'object', properties: { agentId: { type: 'string' }, task: { type: 'string' } }, required: ['agentId','task'], additionalProperties: false } }] : [])] };
    else if (request.method === 'tools/call') {
      try { if (request.params.name === 'delegate_worker' && process.env.OFFICE_WORKER_URL) { const response = await fetch(process.env.OFFICE_WORKER_URL, { method: 'POST', headers: { Origin: 'http://localhost:3000', Authorization: `Bearer ${process.env.OFFICE_WORKER_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request.params.arguments, turn: process.env.OFFICE_WORKER_TURN }) }); const body = await response.json(); result = { isError: !response.ok || body.state !== 'Completed', content: [{ type: 'text', text: JSON.stringify(body) }] }; } else { if (request.params.name !== gitToolDefinition.name) throw Error('Unknown tool.'); result = { content: [{ type: 'text', text: (await call(request.params.arguments)) || 'Git operation completed.' }] }; } }
      catch (error) { result = { isError: true, content: [{ type: 'text', text: String(error.message).slice(0, 6000) }] }; }
    } else if (request.method === 'ping') result = {};
    else { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Method not found' } }) + '\n'); return; }
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
  }); });
}
