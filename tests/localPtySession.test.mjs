import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import {
  collectDescendantPids,
  terminateProcessTree,
} from '../dist/main/session/LocalPtySession.js';

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test('terminateProcessTree kills descendant processes that ignore SIGHUP/SIGTERM', async () => {
  if (process.platform !== 'linux') {
    return;
  }

  const parent = spawn('sh', ['-c', 'trap "" HUP TERM; sleep 30 & wait'], {
    stdio: 'ignore',
  });
  assert.ok(parent.pid, 'parent pid should exist');

  // Give shell a brief moment to spawn the background sleep child
  let descendants = [];
  for (let i = 0; i < 20; i++) {
    descendants = collectDescendantPids(parent.pid);
    if (descendants.length > 0) break;
    await new Promise((r) => setTimeout(r, 25));
  }

  assert.ok(descendants.length >= 1, 'should detect spawned descendant PID');
  const childPid = descendants[0];

  await terminateProcessTree(parent.pid, () => {
    parent.kill('SIGHUP');
  });

  // Allow kernel/libuv a tick to reap parent
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(isRunning(childPid), false, 'descendant process should be terminated');
  assert.equal(isRunning(parent.pid), false, 'parent process should be terminated');
});
