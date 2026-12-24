import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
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
    if (action === 'merge-worktree') {
      const target = ref(branch);
      const source = ref(message);
      await run(['fetch', ref(remote)]);
      const targetRef = `refs/remotes/${remote}/${target}`;
      const sourceRef = source.startsWith('refs/') ? source : `refs/remotes/${remote}/${source}`;
      await run(['show-ref', '--verify', targetRef]);
      await run(['show-ref', '--verify', sourceRef]);
      const temp = await mkdtemp(path.join(os.tmpdir(), 'artificial-office-merge-'));
      const mergePath = path.join(temp, target);
      try {
        await run(['worktree', 'add', '--detach', mergePath, targetRef]);
        const mergeRun = async args => {
          const { stdout, stderr } = await exec('git', ['-c','core.hooksPath=','-c','commit.gpgsign=false',...args], {cwd:mergePath,windowsHide:true,timeout:90000,maxBuffer:1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}});
          return (stdout+stderr).trim();
        };
        try { await mergeRun(['merge','--no-edit',sourceRef]); }
        catch (error) {
          const conflicts = await mergeRun(['diff','--name-only','--diff-filter=U']).catch(() => '');
          throw Error(`Merge failed before push. Conflicting files:\n${conflicts || '(none reported)'}\nGit output:\n${error.stdout || ''}\n${error.stderr || error.message}`);
        }
        const hash = await mergeRun(['rev-parse','HEAD']);
        await mergeRun(['push',ref(remote),`HEAD:refs/heads/${target}`]);
        const pushed = await run(['ls-remote',ref(remote),`refs/heads/${target}`]);
        if (pushed.split(/\s+/)[0] !== hash) throw Error('Push completed but remote verification did not match the merge commit.');
        return `Merged ${sourceRef} into ${target} in a separate worktree and pushed ${hash} to ${remote}/${target}.`;
      } finally {
        try { await run(['worktree','remove','--force',mergePath]); } catch {}
        await rm(temp,{recursive:true,force:true});
      }
    }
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

export const gitToolDefinition = { name: 'repository_git', description: 'Git operations in the Artificial Office repository. Mutations only when explicitly requested by the owner in chat. Includes merge-worktree, which fetches, merges a remote source into a remote target in an isolated temporary worktree, pushes, verifies, then removes the temporary worktree. It preserves the active worktree and its files. No force push, reset, arbitrary commands, or credential reads.', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['status','branches','diff','stage','commit','fetch','push','checkout','merge','merge-worktree'] }, files: { type: 'array', items: { type: 'string' } }, message: { type: 'string' }, branch: { type: 'string' }, remote: { type: 'string' } }, required: ['action'], additionalProperties: false } };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const call = createGitTool(await realpath(process.argv[2]));
  let queue = Promise.resolve();
  const lines = readline.createInterface({ input: process.stdin });
  lines.on('line', line => { queue = queue.then(async () => {
    let request; try { request = JSON.parse(line); } catch { return; }
    if (request.id === undefined) return;
    let result;
    if (request.method === 'initialize') result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'artificial-office-git', version: '1.0.0' } };
    else if (request.method === 'tools/list') result = { tools: [gitToolDefinition, ...(process.env.OFFICE_WORKER_URL ? [{ name: 'delegate_worker', description: 'Delegate a task to a registered specialist and wait for the actual report. Set conference=true when discussion is useful. Supply conferenceWith with the IDs of ALL relevant registered workers so they gather at the table together with the PM. They automatically sit in the conference room during the discussion and return afterward. Include the PM questions or prior worker findings in the task.', inputSchema: { type: 'object', properties: { agentId: { type: 'string' }, task: { type: 'string' }, conference: { type: 'boolean' }, conferenceWith: { type: 'array', items: { type: 'string' }, maxItems: 5 } }, required: ['agentId','task'], additionalProperties: false } }] : [])] };
    else if (request.method === 'tools/call') {
      try { if (request.params.name === 'delegate_worker' && process.env.OFFICE_WORKER_URL) { const response = await fetch(process.env.OFFICE_WORKER_URL, { method: 'POST', headers: { Origin: 'http://localhost:3000', Authorization: `Bearer ${process.env.OFFICE_WORKER_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request.params.arguments, turn: process.env.OFFICE_WORKER_TURN }) }); const body = await response.json(); result = { isError: !response.ok || body.state !== 'Completed', content: [{ type: 'text', text: JSON.stringify(body) }] }; } else { if (request.params.name !== gitToolDefinition.name) throw Error('Unknown tool.'); result = { content: [{ type: 'text', text: (await call(request.params.arguments)) || 'Git operation completed.' }] }; } }
      catch (error) { result = { isError: true, content: [{ type: 'text', text: String(error.message).slice(0, 6000) }] }; }
    } else if (request.method === 'ping') result = {};
    else { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Method not found' } }) + '\n'); return; }
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
  }); });
}
