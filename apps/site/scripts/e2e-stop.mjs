import { checkout, worktreePort } from './e2e-port.mjs';
import { listeners, ownerOf, stopServer } from './e2e-server.mjs';

// `pnpm e2e:stop` (#310): stops the servers on this worktree's `e2e` and `e2e:real` ports that belong to this
// checkout, and leaves another checkout's alone (#1).
const { checkoutPath } = checkout();
let stopped = 0;
for (const port of new Set([worktreePort(false), worktreePort(true)])) {
  for (const pid of listeners(port)) {
    const owner = ownerOf(pid);
    if (owner !== checkoutPath) {
      console.log(`Left the server on port ${port} (pid ${pid}) alone: it belongs to ${owner ?? 'another checkout'}.`);
      continue;
    }
    if (stopServer(pid)) {
      console.log(`Stopped the e2e server on port ${port} (pid ${pid}).`);
      stopped++;
    }
  }
}
if (!stopped) console.log('No e2e server is running for this worktree.');
