import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowOutboundMessage, FlowPull } from '@napplet/core';
import { connectShell, onShellMessage } from '../boundary.js';
import { installFakeShell } from '../test-support/fake-shell.js';
import { installFlowShim } from './shim.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('NAP-FLOW private transport', () => {
  it('moves bytes on the sole authenticated port and revokes an outstanding callback', async () => {
    let host!: MessagePort;
    const hello = vi.fn((_message: unknown, _origin: string, ports: MessagePort[]) => { host = ports[0]; });
    vi.stubGlobal('window', { parent: { postMessage: hello } });
    connectShell();
    const unrelated = vi.fn();
    const off = onShellMessage(unrelated);
    const api = installFlowShim(true)!;
    const results: boolean[] = [];
    const reasons: string[] = [];
    const seen: FlowPull[] = [];
    try {
      expect(hello).toHaveBeenCalledTimes(1);
      expect(hello.mock.calls[0].slice(0, 2)).toEqual([{ type: 'napplet.hello' }, '*']);
      expect(hello.mock.calls[0][2]).toHaveLength(1);
      expect(hello.mock.calls[0][2][0]).toBe(host);
      expect(installFlowShim(true)).toBe(api);
      api.onOpened(flow => {
        flow.onClosed(reason => reasons.push(reason));
        flow.onPull(pull => {
          seen.push(pull);
          const { payload } = pull;
          if (!(payload instanceof ArrayBuffer)) throw new TypeError('Expected a backing buffer');
          results.push(flow.reply(pull.id, new Uint8Array(payload, 1, 2), { transfer: [payload] }));
        });
      });
      const response = new Promise<FlowOutboundMessage>(resolve => {
        host.onmessage = event => resolve(event.data);
      });
      const bytes = new Uint8Array([0, 1, 255, 2]);
      host.postMessage({ type: 'flow.opened', flowId: 'v', format: 'example.thumbnail', ticksPerSecond: 25, capacity: 1 });
      host.postMessage({ type: 'flow.pull', flowId: 'v', id: 'a', start: 20, length: 1, payload: bytes.buffer }, [bytes.buffer]);
      expect(bytes.byteLength).toBe(0);
      const message = await response;
      expect(message).toEqual({ type: 'flow.pull.result', flowId: 'v', id: 'a', payload: new Uint8Array([1, 255]) });
      if (!('payload' in message) || !(message.payload instanceof Uint8Array)) throw new Error('Missing numeric view');
      expect(message.payload.byteOffset).toBe(1);
      expect(message.payload.buffer.byteLength).toBe(4);
      expect((seen[0].payload as ArrayBuffer).byteLength).toBe(0);
      expect(results).toEqual([true]);
      expect(unrelated).not.toHaveBeenCalled();
      expect(installFlowShim(false)).toBeUndefined();
      expect(reasons).toEqual(['revoked']);
      expect(installFlowShim(true)).not.toBe(api);
      expect(hello).toHaveBeenCalledTimes(1);
    } finally {
      installFlowShim(false);
      off();
      host.close();
    }
  });
});

it('captures the task scheduler at connection time and leaves other domains on the original route', () => {
  let drain!: () => void;
  vi.stubGlobal('scheduler', { postTask: (fn: () => void) => { drain = fn; } });
  const shell = installFakeShell();
  const api = installFlowShim(true)!;
  const receive = vi.fn();
  const off = onShellMessage(receive);
  vi.stubGlobal('scheduler', { postTask: () => { throw new Error('replaced scheduler'); } });
  api.onOpened(flow => { flow.signal(false); });
  shell.deliver({});
  shell.deliver(null);
  shell.deliver({ type: 'theme.changed', theme: {} });
  shell.deliver({ type: 'flow.opened', flowId: 'v', capacity: 1, ticksPerSecond: 25, format: 'example.thumbnail' });
  expect(receive).toHaveBeenCalledExactlyOnceWith({ type: 'theme.changed', theme: {} });
  expect(shell.sent).toEqual([]);
  drain();
  expect(shell.sent).toEqual([{ type: 'flow.signal', flowId: 'v', payload: false }]);
  off();
  installFlowShim(false);
});

it('retires FLOW asynchronously on private-port failure without interrupting other domains', () => {
  const tasks: Array<() => void> = [];
  vi.stubGlobal('scheduler', { postTask: (task: () => void) => { tasks.push(task); } });
  const shell = installFakeShell();
  const reasons = vi.fn();
  const otherDomain = vi.fn();
  const api = installFlowShim(true)!;
  const off = onShellMessage(otherDomain);
  api.onOpened(flow => { flow.onClosed(reasons); });

  shell.deliver({ type: 'flow.opened', flowId: 'v', capacity: 1, ticksPerSecond: 25, format: 'example.thumbnail' });
  shell.deliver({ type: 'flow.closed', flowId: 'v', reason: 'revoked' });
  shell.fail();
  shell.deliver({ type: 'theme.changed', theme: {} });
  shell.close();

  expect(reasons).not.toHaveBeenCalled();
  expect(installFlowShim(true)).toBeUndefined();
  expect(otherDomain).toHaveBeenCalledExactlyOnceWith({ type: 'theme.changed', theme: {} });
  for (const task of tasks) task();
  expect(reasons).toHaveBeenCalledExactlyOnceWith('revoked');
  expect(installFlowShim(false)).toBeUndefined();
  off();
});

it('retires FLOW asynchronously when the private port closes', () => {
  const tasks: Array<() => void> = [];
  vi.stubGlobal('scheduler', { postTask: (task: () => void) => { tasks.push(task); } });
  const shell = installFakeShell();
  const reasons = vi.fn();
  const api = installFlowShim(true)!;
  api.onOpened(flow => { flow.onClosed(reasons); });

  shell.deliver({ type: 'flow.opened', flowId: 'v', capacity: 1, ticksPerSecond: 25, format: 'example.thumbnail' });
  shell.close();

  expect(reasons).not.toHaveBeenCalled();
  for (const task of tasks) task();
  expect(reasons).toHaveBeenCalledExactlyOnceWith('revoked');
  expect(installFlowShim(true)).toBeUndefined();
  expect(installFlowShim(false)).toBeUndefined();
});

it('does not reopen FLOW after private-port loss before registration', () => {
  const shell = installFakeShell();
  connectShell();
  shell.fail();
  expect(installFlowShim(true)).toBeUndefined();
  expect(installFlowShim(false)).toBeUndefined();
});

it('keeps FLOW available when a private port exposes handler properties only', () => {
  vi.stubGlobal('MessageChannel', class {
    port1 = { close() {}, onmessage: null, postMessage() {} };
    port2 = {};
  });
  vi.stubGlobal('window', { parent: { postMessage() {} } });
  expect(installFlowShim(true)).toEqual({ onOpened: expect.any(Function) });
  expect(installFlowShim(false)).toBeUndefined();
});
