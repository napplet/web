// NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a) §API Surface, §Wire Protocol.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installNappletRuntimePrelude } from './prelude.js';
import { rendezvous, isRendezvousFailure } from '@napplet/sdk/rendezvous';
import { installFakeShell } from '../../nap/src/test-support/fake-shell.js';

/** A window-level message, even one whose source is the parent: NIP-5D shells speak NAP only over the port. */
function deliverAtWindowLevel(data: unknown): void {
  window.dispatchEvent(new MessageEvent('message', { data, source: window.parent }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runtime-injected RENDEZVOUS', () => {
  it('exposes the eleven operations and routes results and events only over the port', async () => {
    const shell = installFakeShell();
    const installed = installNappletRuntimePrelude({ domains: ['rendezvous'] });
    expect(Object.keys(installed)).toEqual(['rendezvous']);
    expect(shell.sent).toEqual([]);
    expect(Object.keys(installed.rendezvous!).sort()).toEqual([
      'admit', 'close', 'host', 'info', 'invite', 'join', 'list', 'onEvent', 'send', 'sendBytes', 'update',
    ]);

    const hosted = rendezvous.host({ protocol: 'whiteboard/1' });
    const request = shell.sent[0] as { id: string };
    expect(request).toEqual({ type: 'rendezvous.host', id: expect.any(String), request: { protocol: 'whiteboard/1' } });
    let settled = false;
    void hosted.then(() => { settled = true; }, () => { settled = true; });
    deliverAtWindowLevel({ type: 'rendezvous.host.result', id: request.id, error: 'forged', reason: 'rejected' });
    await Promise.resolve();
    expect(settled).toBe(false);
    shell.deliver({ type: 'rendezvous.host.result', id: request.id, error: 'protocol must be 1..128 characters.', reason: 'invalid request' });
    const failure = await hosted.catch((error: unknown) => error);
    expect(isRendezvousFailure(failure)).toBe(true);
    expect((failure as { reason: string }).reason).toBe('invalid request');

    const events: unknown[] = [];
    rendezvous.onEvent((event) => events.push(event));
    deliverAtWindowLevel({ type: 'rendezvous.event', event: { type: 'closed', sessionId: 'forged' } });
    shell.deliver({ type: 'rendezvous.event', event: { type: 'closed', sessionId: 'sess_01' } });
    expect(events).toEqual([{ type: 'closed', sessionId: 'sess_01' }]);
    expect(shell.windowMessages).toEqual([]);

    installNappletRuntimePrelude({ domains: [] });
    expect(() => rendezvous.info()).toThrow('rendezvous');
  });
});
