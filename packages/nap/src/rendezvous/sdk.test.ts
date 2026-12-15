import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from './sdk.js';

beforeEach(() => { vi.stubGlobal('window', {}); });
afterEach(() => { vi.unstubAllGlobals(); });

const arity: Record<string, number> = {
  info: 0, host: 1, update: 2, list: 1, join: 1, invite: 2, admit: 3,
  send: 3, sendBytes: 3, close: 2, onEvent: 1,
};

describe('rendezvous SDK', () => {
  it.each(Object.keys(arity))('%s delegates at call time and preserves the runtime result', (method) => {
    const helper = sdk[`rendezvous${method[0].toUpperCase()}${method.slice(1)}` as keyof typeof sdk] as (...args: unknown[]) => unknown;
    expect(() => helper()).toThrow('window.napplet.rendezvous is unavailable');
    const result = Promise.resolve({ marker: method });
    const call = vi.fn(() => result);
    vi.stubGlobal('window', { napplet: { rendezvous: { [method]: call } } });
    const args = ['a', 'b', 'c'];
    expect(helper(...args)).toBe(result);
    expect(call.mock.calls[0]).toEqual(args.slice(0, arity[method]));
  });

  it('recognizes reason-carrying rejections without widening the reason set', () => {
    expect(sdk.isRendezvousFailure(Object.assign(new Error('Unknown session.'), { reason: 'invalid request' }))).toBe(true);
    expect(sdk.isRendezvousFailure({ message: 'No relay', reason: 'privacy unsupported' })).toBe(true);
    expect(sdk.isRendezvousFailure(Object.assign(new Error('x'), { reason: 'nope' }))).toBe(false);
    expect(sdk.isRendezvousFailure(new Error('rendezvous.host timed out'))).toBe(false);
    expect(sdk.isRendezvousFailure(null)).toBe(false);
  });
});
