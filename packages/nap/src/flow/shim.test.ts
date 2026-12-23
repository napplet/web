import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowOutboundMessage, FlowPull } from '@napplet/core';
import { connectShell, onShellMessage } from '../boundary.js';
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
