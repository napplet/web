import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as subpath from '@napplet/sdk/flow';
import * as root from '@napplet/sdk';

test('FLOW entry points observe late injection, replacement and removal', () => {
  const previous = globalThis.window;
  try {
    assert.equal(root.flow, subpath.flow);
    assert.equal(root.FLOW_DOMAIN, 'flow');
    assert.equal(subpath.FLOW_DOMAIN, 'flow');
    const onOpened = () => undefined;
    globalThis.window = { napplet: {} };
    for (const helper of [root.flow.onOpened, root.flowOnOpened, subpath.onOpened, subpath.flowOnOpened]) {
      globalThis.window.napplet = {};
      assert.throws(() => helper(onOpened), /flow is unavailable/);
      const stop = () => undefined;
      globalThis.window.napplet.flow = {
        onOpened(listener) {
          assert.equal(listener, onOpened);
          return stop;
        },
      };
      assert.equal(helper(onOpened), stop);
    }
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
