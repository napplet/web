// NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a) §API Surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as subpath from '@napplet/sdk/rendezvous';
import * as root from '@napplet/sdk';

const arity = {
  info: 0, host: 1, update: 2, list: 1, join: 1, invite: 2, admit: 3,
  send: 3, sendBytes: 3, close: 2, onEvent: 1,
};

test('root, subpath, aliases and helpers delegate every NAP-RENDEZVOUS operation to the current runtime', () => {
  const previous = globalThis.window;
  try {
    assert.equal(root.rendezvous, subpath.rendezvous);
    assert.equal(root.RENDEZVOUS_DOMAIN, 'rendezvous');
    assert.deepEqual(Object.keys(root.rendezvous).sort(), Object.keys(arity).sort());
    for (const [method, count] of Object.entries(arity)) {
      const args = [{ marker: method }, 'second', 'third'].slice(0, count);
      const result = Promise.resolve({ marker: method });
      const runtime = { [method](...received) { assert.deepEqual(received, args); return result; } };
      globalThis.window = { napplet: { rendezvous: runtime } };
      const helper = `rendezvous${method[0].toUpperCase()}${method.slice(1)}`;
      assert.equal(root.rendezvous[method](...args), result);
      assert.equal(subpath[method](...args), result);
      assert.equal(root[helper](...args), result);
      assert.equal(subpath[helper](...args), result);
      globalThis.window.napplet = {};
      assert.throws(() => subpath.rendezvous[method](...args), /rendezvous.*unavailable/);
    }
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('failure recognition and the closed reason set reach SDK consumers', () => {
  assert.equal(subpath.RENDEZVOUS_FAILURE_REASONS.length, 12);
  assert.equal(root.isRendezvousFailure, subpath.isRendezvousFailure);
  assert.equal(subpath.isRendezvousFailure(Object.assign(new Error('Unknown session.'), { reason: 'invalid request' })), true);
  assert.equal(subpath.isRendezvousFailure(new Error('rendezvous.host timed out')), false);
});
