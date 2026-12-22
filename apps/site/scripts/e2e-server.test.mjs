import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { checkPort, stopServer } from './e2e-server.mjs';

// A port collision between checkouts (#1): a server on the e2e port that belongs to another checkout is never used
// or stopped by this one. A server belongs to the checkout its working directory is in (`next start` runs in
// `apps/site`); a linked worktree inside the main checkout's folder (`.claude/worktrees/…`) is another checkout.

const SITE = resolve(import.meta.dirname, '..');
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

let root;
let mainCheckout;
let linkedWorktree;
const servers = [];

/** A plain HTTP server listening on a free port, run from `cwd`, as `next start` runs from a checkout's apps/site. */
function serve(cwd) {
  return new Promise((done, fail) => {
    const child = spawn(
      process.execPath,
      ['-e', "const s = require('node:http').createServer(); s.listen(0, () => console.log(s.address().port));"],
      { cwd, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    servers.push(child);
    child.once('error', fail);
    child.stdout.once('data', (data) => done({ child, port: Number(String(data).trim()) }));
  });
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const exited = (child) =>
  child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : new Promise((r) => child.once('exit', r));

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'books-e2e-server-')));
  mainCheckout = join(root, 'books');
  mkdirSync(join(mainCheckout, 'apps', 'site'), { recursive: true });
  git(mainCheckout, 'init', '-q');
  git(mainCheckout, 'commit', '-q', '--allow-empty', '-m', 'init');
  linkedWorktree = join(mainCheckout, '.claude', 'worktrees', 'other');
  git(mainCheckout, 'worktree', 'add', '-q', '-b', 'other', linkedWorktree);
  mkdirSync(join(linkedWorktree, 'apps', 'site'), { recursive: true });
});

afterEach(async () => {
  for (const child of servers.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited(child);
  }
});

afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('checkPort', () => {
  it("fails, naming the other checkout and E2E_PORT, when another checkout's server holds the port", async () => {
    const { port } = await serve(join(linkedWorktree, 'apps', 'site'));
    let error;
    try {
      await checkPort({ port, checkoutPath: mainCheckout });
    } catch (e) {
      error = e;
    }
    expect(error, 'checkPort should fail for a server from another checkout').toBeInstanceOf(Error);
    expect(error.message).toContain(linkedWorktree);
    expect(error.message).toContain('E2E_PORT');
  });

  it("lets a run reuse this checkout's own server on the port", async () => {
    const { child, port } = await serve(join(linkedWorktree, 'apps', 'site'));
    await expect(
      Promise.resolve().then(() => checkPort({ port, checkoutPath: linkedWorktree })),
    ).resolves.not.toThrow();
    expect(alive(child.pid)).toBe(true);
  });
});

describe('pnpm e2e:stop', () => {
  const stop = (port) =>
    execFileSync(process.execPath, ['scripts/e2e-stop.mjs'], {
      cwd: SITE,
      encoding: 'utf8',
      env: { ...process.env, E2E_PORT: String(port) },
    });

  it("leaves another checkout's server alone, says so, and exits 0", async () => {
    const { child, port } = await serve(join(linkedWorktree, 'apps', 'site'));
    const out = stop(port); // execFileSync throws on a non-zero exit
    expect(out).toContain(String(child.pid));
    expect(out).toContain(linkedWorktree);
    await new Promise((r) => setTimeout(r, 300));
    expect(alive(child.pid)).toBe(true);
  });

  it("still stops this checkout's own server", async () => {
    const { child, port } = await serve(SITE);
    stop(port);
    await Promise.race([exited(child), new Promise((r) => setTimeout(r, 5000))]);
    expect(alive(child.pid)).toBe(false);
  });
});

describe('stopServer', () => {
  it('does not throw when the process has already ended', async () => {
    const { child } = await serve(SITE);
    child.kill('SIGKILL');
    await exited(child);
    await expect(Promise.resolve().then(() => stopServer(child.pid))).resolves.not.toThrow();
  });
});
