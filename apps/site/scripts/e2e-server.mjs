import { execFileSync } from 'node:child_process';

// Two worktrees can hash to the same e2e port (#1). A server on the port belongs to the checkout (git top level) its
// working directory is in, so a run never tests, and `pnpm e2e:stop` never stops, another checkout's server.

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** The pids listening on `port`. */
export function listeners(port) {
  try {
    const out = run('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN']);
    return [...new Set(out.split('\n').filter(Boolean).map(Number))];
  } catch {
    return []; // lsof exits 1 when nothing listens
  }
}

/** The checkout a process runs in: the git top level of its working directory, else that directory. */
export function ownerOf(pid) {
  let cwd;
  try {
    const out = run('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn']);
    cwd = out
      .split('\n')
      .find((line) => line.startsWith('n'))
      ?.slice(1);
  } catch {
    return undefined; // the process has ended, or is not ours to read
  }
  if (!cwd) return undefined;
  try {
    return run('git', ['-C', cwd, 'rev-parse', '--show-toplevel']).trim();
  } catch {
    return cwd;
  }
}

/** Throws when a server from another checkout listens on `port`; returns when it is this checkout's, or none is. */
export function checkPort({ port, checkoutPath }) {
  for (const pid of listeners(port)) {
    const owner = ownerOf(pid);
    if (owner === checkoutPath) continue;
    throw new Error(
      `Port ${port} is held by a server from another checkout (pid ${pid}, ${owner ?? 'checkout unknown'}). ` +
        `Set E2E_PORT to a free port for this run (e.g. E2E_PORT=${port + 1000}), or stop that server from its own checkout.`,
    );
  }
}

/** Stops `pid` with SIGTERM; a process that has already ended is not an error. Returns whether it was signalled. */
export function stopServer(pid) {
  try {
    process.kill(pid, 'SIGTERM');
    return true;
  } catch (e) {
    if (e.code === 'ESRCH') return false;
    throw e;
  }
}
