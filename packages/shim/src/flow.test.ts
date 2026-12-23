import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowHandle } from '@napplet/core';
import { flow } from '@napplet/sdk/flow';
import { installFakeShell } from '../../nap/src/test-support/fake-shell.js';
import { installNappletRuntimePrelude } from './prelude.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runtime-injected FLOW', () => {
  it('isolates work from other grants and revokes on the original authenticated connection', () => {
    const tasks: Array<() => void> = [];
    const postTask = vi.fn((task: () => void) => { tasks.push(task); });
    vi.stubGlobal('scheduler', { postTask });
    const shell = installFakeShell();
    const opened = { type: 'flow.opened', flowId: 'v', format: 'example.thumbnail', ticksPerSecond: 25, capacity: 2 };
    const filtered = installNappletRuntimePrelude({ domains: ['flow'], maturity: {} });
    expect(filtered).not.toHaveProperty('flow');
    shell.deliver(opened);
    expect(() => flow.onOpened(vi.fn())).toThrow('flow');
    expect(postTask).not.toHaveBeenCalled();
    const installed = installNappletRuntimePrelude({ domains: ['flow', 'resource', 'theme'] });
    expect(Object.keys(installed.flow!)).toEqual(['onOpened']);
    expect(installed).not.toHaveProperty('inc');
    const reasons = vi.fn();
    const received = vi.fn();
    let active!: FlowHandle;
    const stop = flow.onOpened(handle => {
      active = handle;
      handle.onClosed(reasons);
      handle.onSignal(received);
      handle.onPull(item => { handle.reply(item.id, item.payload); });
    });
    const payload = { type: 'resource.bytes', url: 'https://example.invalid/inert', nested: { method: 'sign_event' } };
    window.dispatchEvent(new MessageEvent('message', { data: opened, source: window.parent }));
    expect(tasks).toHaveLength(0);
    shell.deliver(opened);
    shell.deliver({ type: 'flow.signal', flowId: 'v', payload });
    shell.deliver({ type: 'flow.pull', flowId: 'v', id: 'a', start: 20, length: 1, payload });
    expect(received).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(1);
    tasks[0]();
    expect(received).toHaveBeenCalledExactlyOnceWith(payload);
    expect(shell.sent).toEqual([{ type: 'flow.pull.result', flowId: 'v', id: 'a', payload }]);
    shell.deliver({ type: 'flow.signal', flowId: 'v', payload });
    stop();
    installNappletRuntimePrelude({ domains: ['theme'] });
    tasks[1]();
    expect(reasons).toHaveBeenCalledExactlyOnceWith('revoked');
    expect(active.signal(null)).toBe(false);
    expect(received).toHaveBeenCalledTimes(1);
    expect(shell.hellos).toBe(1);
    expect(shell.windowMessages).toEqual([]);
  });
});
