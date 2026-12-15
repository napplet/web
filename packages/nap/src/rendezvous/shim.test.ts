// NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a) §Wire Protocol, §Examples.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeShell, type FakeShell } from '../test-support/fake-shell.js';

let shell: FakeShell;
let uuidCounter = 0;
let originalCryptoDescriptor: PropertyDescriptor | undefined;

const SESSION = {
  id: 'sess_01',
  role: 'host',
  protocol: 'whiteboard/1',
  channel: 'default',
  state: 'connecting',
  room: '5052a15ff704c072a755ee855bc7977b7045c9dcf577cd9f0adb3965db19e3e1',
  identity: 'ephemeral',
  selfPeerId: 'p_self',
  privacy: 'direct',
  admission: 'auto',
  delivery: { ordered: true },
  maxPayloadBytes: 16384,
  signaling: { relays: ['wss://relay.example/'] },
};

beforeEach(() => {
  uuidCounter = 0;
  originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { randomUUID: () => `r${++uuidCounter}` },
  });
  shell = installFakeShell();
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  if (originalCryptoDescriptor) Object.defineProperty(globalThis, 'crypto', originalCryptoDescriptor);
  else Reflect.deleteProperty(globalThis, 'crypto');
  vi.unstubAllGlobals();
});

describe('rendezvous shim', () => {
  it('hosts a session and resolves the flat session field (Example 1)', async () => {
    const { handleRendezvousMessage, host } = await import('./shim.js');
    const promise = host({ protocol: 'whiteboard/1' });
    expect(shell.sent[0]).toEqual({ type: 'rendezvous.host', id: 'r1', request: { protocol: 'whiteboard/1' } });
    handleRendezvousMessage({ type: 'rendezvous.host.result', id: 'r1', session: SESSION });
    await expect(promise).resolves.toEqual({ session: SESSION });
  });

  it('rejects with a RendezvousError carrying reason (Example 3)', async () => {
    const { handleRendezvousMessage, join, RendezvousError } = await import('./shim.js');
    const promise = join({ protocol: 'jam/1', room: 'abc', privacy: 'relayed' });
    handleRendezvousMessage({
      type: 'rendezvous.join.result', id: 'r1',
      error: 'This shell has no IP-private relay or mesh configured.', reason: 'privacy unsupported',
    });
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RendezvousError);
    expect(error).toMatchObject({ reason: 'privacy unsupported', message: 'This shell has no IP-private relay or mesh configured.' });
  });

  it('falls back to a plain Error when reason is not a known FailureReason', async () => {
    const { handleRendezvousMessage, close, RendezvousError } = await import('./shim.js');
    const promise = close('sess_01');
    handleRendezvousMessage({ type: 'rendezvous.close.result', id: 'r1', error: 'boom', reason: 'mystery' });
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(RendezvousError);
  });

  it('projects info, list, invite, and admit results', async () => {
    const { handleRendezvousMessage, info, list, invite, admit } = await import('./shim.js');
    const infoP = info();
    const listP = list({ protocol: 'whiteboard/1', limit: 5 });
    const inviteP = invite('sess_01', { pubkeys: ['a'.repeat(64)] });
    const admitP = admit('sess_01', 'req_9', false);
    expect(shell.sent.map((m) => m.type)).toEqual(['rendezvous.info', 'rendezvous.list', 'rendezvous.invite', 'rendezvous.admit']);
    expect(shell.sent[3]).toEqual({ type: 'rendezvous.admit', id: 'r4', sessionId: 'sess_01', requestId: 'req_9', accept: false });
    handleRendezvousMessage({ type: 'rendezvous.info.result', id: 'r1', features: ['bytes'], maxPayloadBytes: 16384, maxRoomLength: 64, transports: ['direct'] });
    handleRendezvousMessage({ type: 'rendezvous.list.result', id: 'r2', listings: [], complete: false });
    handleRendezvousMessage({ type: 'rendezvous.invite.result', id: 'r3', status: 'sent', count: 1 });
    handleRendezvousMessage({ type: 'rendezvous.admit.result', id: 'r4', status: 'rejected' });
    await expect(infoP).resolves.toEqual({ features: ['bytes'], maxPayloadBytes: 16384, maxRoomLength: 64, transports: ['direct'] });
    await expect(listP).resolves.toEqual({ listings: [], complete: false });
    await expect(inviteP).resolves.toEqual({ status: 'sent', count: 1 });
    await expect(admitP).resolves.toEqual({ status: 'rejected' });
  });

  it('omits absent optional fields instead of sending undefined or null', async () => {
    const { send, sendBytes, close, invite } = await import('./shim.js');
    void send('sess_01', { hello: true });
    void sendBytes('sess_01', 'AAEC/w==', 'p_2');
    void close('sess_01');
    void invite('sess_01');
    expect(shell.sent).toEqual([
      { type: 'rendezvous.send', id: 'r1', sessionId: 'sess_01', payload: { hello: true } },
      { type: 'rendezvous.sendBytes', id: 'r2', sessionId: 'sess_01', bytes: 'AAEC/w==', to: 'p_2' },
      { type: 'rendezvous.close', id: 'r3', sessionId: 'sess_01' },
      { type: 'rendezvous.invite', id: 'r4', sessionId: 'sess_01' },
    ]);
  });

  it('ignores results with a mismatched type or unknown id', async () => {
    const { handleRendezvousMessage, send } = await import('./shim.js');
    let settled = false;
    void send('sess_01', 1).then(() => { settled = true; });
    handleRendezvousMessage({ type: 'rendezvous.close.result', id: 'r1' });
    handleRendezvousMessage({ type: 'rendezvous.send.result', id: 'other' });
    await Promise.resolve();
    expect(settled).toBe(false);
    handleRendezvousMessage({ type: 'rendezvous.send.result', id: 'r1' });
    await Promise.resolve();
    expect(settled).toBe(true);
  });

  it('routes rendezvous.event to local listeners without wire traffic', async () => {
    const { handleRendezvousMessage, onEvent } = await import('./shim.js');
    const seen: unknown[] = [];
    const sub = onEvent((event) => seen.push(event));
    expect(shell.sent).toEqual([]);
    const event = { type: 'closed', sessionId: 'sess_01' };
    handleRendezvousMessage({ type: 'rendezvous.event', event });
    sub.close();
    handleRendezvousMessage({ type: 'rendezvous.event', event });
    expect(seen).toEqual([event]);
    expect(shell.sent).toEqual([]);
  });

  it('rejects outstanding requests on dispose', async () => {
    const { installRendezvousShim, info } = await import('./shim.js');
    const dispose = installRendezvousShim();
    const promise = info();
    dispose();
    await expect(promise).rejects.toThrow('rendezvous shim disposed');
  });
});
