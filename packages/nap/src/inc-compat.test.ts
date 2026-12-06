import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRegisteredDomains } from '@napplet/core';
import {
  DOMAIN as INC_DOMAIN,
  emit,
  handleIncEvent,
  handleIncMessage,
  incEmit,
  incOn,
  installIncShim,
  list,
  onOpened,
  on,
  open,
} from './inc/index.js';
import {
  DOMAIN as IFC_DOMAIN,
  handleIfcEvent,
  ifcEmit,
  ifcOn,
  installIfcShim,
} from './ifc/index.js';
import { installFakeShell, type FakeShell } from './test-support/fake-shell.js';

let shell: FakeShell;
let incEmitSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  incEmitSpy = vi.fn();
  shell = installFakeShell({ napplet: { inc: { emit: incEmitSpy } } });
});

afterEach(() => {
  installIncShim()();
  vi.unstubAllGlobals();
});

describe('deprecated IFC compatibility wrapper', () => {
  it('forwards to the canonical INC exports without registering an ifc domain', () => {
    expect(INC_DOMAIN).toBe('inc');
    expect(IFC_DOMAIN).toBe('inc');
    expect(installIfcShim).toBe(installIncShim);
    expect(handleIfcEvent).toBe(handleIncEvent);
    expect(ifcEmit).toBe(incEmit);
    expect(ifcOn).toBe(incOn);

    const domains = getRegisteredDomains();
    expect(domains).toContain('inc');
    expect(domains).not.toContain('ifc');
  });

  it('keeps the old shim subpath as an alias to inc emit/on functions', async () => {
    const ifcShim = await import('./ifc/shim.js');
    const incShim = await import('./inc/shim.js');

    expect(ifcShim.emit).toBe(emit);
    expect(ifcShim.emit).toBe(incShim.emit);
    expect(ifcShim.on).toBe(on);
    expect(ifcShim.on).toBe(incShim.on);
  });
});

describe('INC topic routing', () => {
  describe('emit convention URI transposition', () => {
    it('posts a stable topic with a shallow decoded text payload', () => {
      emit('napplet:profile/open?pubkey=abc%20123&marker=a+b');

      expect(shell.last()).toEqual({
        type: 'inc.emit',
        topic: 'napplet:profile/open',
        payload: { pubkey: 'abc 123', marker: 'a+b' },
      });
    });

    it.each([
      { payload: { pubkey: 'abc123' } },
      { payload: 'opaque text' },
      { payload: ['one', 'two'] },
      { payload: 42 },
      { payload: null },
    ])('forwards a queryless opaque payload unchanged: $payload', ({ payload }) => {
      emit('napplet:profile/open', payload);

      expect(shell.last()).toEqual({
        type: 'inc.emit',
        topic: 'napplet:profile/open',
        payload,
      });
    });

    it('forwards the clean-break incEmit payload without legacy arguments', () => {
      incEmit('napplet:note/open', { body: 'hello' });

      expect(incEmitSpy).toHaveBeenCalledWith('napplet:note/open', { body: 'hello' });
    });

    it.each([
      'custom:topic?name=value',
      'napplet:profile/open/extra?name=value',
    ])('forwards non-documented topic text unchanged: %s', (topic) => {
      emit(topic);

      expect(shell.last()).toEqual({
        type: 'inc.emit',
        topic,
      });
    });

    it.each([
      { name: 'fragment', topic: 'napplet:profile/open#details', payload: undefined },
      { name: 'malformed name escape', topic: 'napplet:profile/open?%E0%A4=value', payload: undefined },
      { name: 'malformed value escape', topic: 'napplet:profile/open?name=%E0%A4', payload: undefined },
      { name: 'repeated raw name', topic: 'napplet:profile/open?a=one&a=two', payload: undefined },
      { name: 'repeated decoded name', topic: 'napplet:profile/open?%61=one&a=two', payload: undefined },
      { name: 'query with explicit payload', topic: 'napplet:profile/open?pubkey=abc123', payload: {} },
    ])('rejects a $name before postMessage', ({ topic, payload }) => {
      expect(() => emit(topic, payload)).toThrow();
      expect(shell.sent).toEqual([]);
    });

    it('preserves plus signs and keeps every query value as text', () => {
      emit('napplet:profile/open?literal=a+b&escaped=%2B&boolean=true&number=42&null=null');

      expect(shell.last()).toEqual({
        type: 'inc.emit',
        topic: 'napplet:profile/open',
        payload: {
          literal: 'a+b',
          escaped: '+',
          boolean: 'true',
          number: '42',
          null: 'null',
        },
      });
    });
  });

  it('delivers a byte-identical topic with its payload and sender', () => {
    const received: unknown[] = [];

    on('napplet:profile/open', (event) => received.push(event));

    handleIncEvent({
      type: 'inc.event',
      topic: 'napplet:profile/open',
      sender: 'social-feed',
      payload: { pubkey: 'abc123' },
    });

    expect(received).toEqual([
      {
        topic: 'napplet:profile/open',
        payload: { pubkey: 'abc123' },
        sender: 'social-feed',
      },
    ]);
  });

  it.each([
    'napplet:profile/open?pubkey=abc123',
    'napplet:profile/open#details',
  ])('rejects a non-stable convention subscription before postMessage: %s', (topic) => {
    expect(() => on(topic, vi.fn())).toThrow(/stable queryless topic/);
    expect(shell.sent).toEqual([]);
  });

  it('keeps non-convention subscription topics opaque even when they contain a query', () => {
    const subscription = on('custom:topic?name=value', vi.fn());

    expect(shell.sent).toContainEqual(
      expect.objectContaining({
        type: 'inc.subscribe',
        topic: 'custom:topic?name=value',
      }),
    );
    expect(shell.windowMessages).toEqual([]);

    subscription.close();
  });

  it('does not normalize, parse, prefix-match, wildcard-match, or case-fold topics', () => {
    const handler = vi.fn();
    on('napplet:profile/caf\u00e9', handler);

    for (const topic of [
      'napplet:profile/caf\u00e9?pubkey=abc123',
      'prefix/napplet:profile/caf\u00e9',
      'napplet:profile/caf\u00e9/suffix',
      'napplet:profile/*',
      'napplet:profile/CAF\u00c9',
      'napplet:profile/cafe\u0301',
    ]) {
      handleIncEvent({ type: 'inc.event', topic, sender: 'social-feed', payload: {} });
    }

    expect(handler).not.toHaveBeenCalled();
  });

  it('does not fabricate omitted optional payload data', () => {
    const received: unknown[] = [];
    on('napplet:dm/open', (event) => received.push(event));

    handleIncEvent({
      type: 'inc.event',
      topic: 'napplet:dm/open',
      sender: 'dm-source',
    });

    expect(received).toEqual([{
      topic: 'napplet:dm/open',
      sender: 'dm-source',
    }]);
  });
});

describe('INC symmetric channels', () => {
  it('returns canonical channel info snapshots', async () => {
    const promise = list();
    const posted = shell.last() as {
      id: string;
    };
    handleIncMessage({
      type: 'inc.channel.list.result',
      id: posted.id,
      channels: [{ id: 'channel-0', peer: 'profile-viewer' }],
    });

    await expect(promise).resolves.toEqual([
      { id: 'channel-0', peer: 'profile-viewer' },
    ]);
  });

  it('resolves an outbound open to a symmetric opaque handle', async () => {
    const promise = open('profile-viewer');
    const posted = shell.last() as {
      id: string;
    };
    handleIncMessage({
      type: 'inc.channel.open.result',
      id: posted.id,
      channelId: 'channel-1',
      peer: 'profile-viewer',
    });

    const handle = await promise;
    expect(handle).toMatchObject({
      id: 'channel-1',
      peer: 'profile-viewer',
      emit: expect.any(Function),
      on: expect.any(Function),
      onClosed: expect.any(Function),
      close: expect.any(Function),
    });
  });

  it('retains early opened, event, and closed notifications for late handlers', () => {
    handleIncMessage({
      type: 'inc.channel.opened',
      channelId: 'channel-2',
      peer: 'note-editor',
    });
    handleIncMessage({
      type: 'inc.channel.event',
      channelId: 'channel-2',
      sender: 'note-editor',
      payload: { sequence: 1 },
    });
    handleIncMessage({
      type: 'inc.channel.event',
      channelId: 'channel-2',
      sender: 'note-editor',
      payload: { sequence: 2 },
    });
    handleIncMessage({
      type: 'inc.channel.closed',
      channelId: 'channel-2',
      reason: 'peer destroyed',
    });

    const opened: unknown[] = [];
    onOpened((handle) => {
      const events: unknown[] = [];
      const closed: unknown[] = [];
      handle.on((event) => events.push(event));
      handle.onClosed((event) => closed.push(event));
      opened.push({ id: handle.id, peer: handle.peer, events, closed });
    });

    expect(opened).toEqual([{
      id: 'channel-2',
      peer: 'note-editor',
      events: [
        { channelId: 'channel-2', sender: 'note-editor', payload: { sequence: 1 } },
        { channelId: 'channel-2', sender: 'note-editor', payload: { sequence: 2 } },
      ],
      closed: [
        { channelId: 'channel-2', reason: 'peer destroyed' },
      ],
    }]);
  });
});

// NAP-INC Channel management (napplet/naps 005a70f): limits apply per channel;
// a limit that prevents delivery closes that channel with a reason and never
// silently drops a handle or message.
describe('INC per-channel limits', () => {
  function channelEvent(channelId: string, sequence: number): void {
    handleIncMessage({ type: 'inc.channel.event', channelId, sender: 'peer', payload: { sequence } });
  }

  it('closes only the overflowing channel when its unclaimed event buffer is full', () => {
    handleIncMessage({ type: 'inc.channel.opened', channelId: 'busy', peer: 'peer' });
    handleIncMessage({ type: 'inc.channel.opened', channelId: 'quiet', peer: 'peer' });
    const handles = new Map<string, Parameters<Parameters<typeof onOpened>[0]>[0]>();
    onOpened((handle) => handles.set(handle.id, handle));

    for (let sequence = 0; sequence <= 100; sequence++) channelEvent('busy', sequence);
    channelEvent('quiet', 0);

    expect(shell.sent.filter((m) => m.type === 'inc.channel.close')).toEqual([
      { type: 'inc.channel.close', channelId: 'busy' },
    ]);

    const busyClosed: unknown[] = [];
    handles.get('busy')!.onClosed((event) => busyClosed.push(event));
    expect(busyClosed).toEqual([{ channelId: 'busy', reason: 'buffer overflow' }]);

    const quietEvents: unknown[] = [];
    const quietClosed: unknown[] = [];
    handles.get('quiet')!.on((event) => quietEvents.push(event));
    handles.get('quiet')!.onClosed((event) => quietClosed.push(event));
    expect(quietEvents).toEqual([{ channelId: 'quiet', sender: 'peer', payload: { sequence: 0 } }]);
    expect(quietClosed).toEqual([]);
  });

  it('closes the arriving channel, not a retained one, when unclaimed handles are full', () => {
    for (let index = 0; index < 100; index++) {
      handleIncMessage({ type: 'inc.channel.opened', channelId: `retained-${index}`, peer: 'peer' });
    }
    handleIncMessage({ type: 'inc.channel.opened', channelId: 'arriving', peer: 'peer' });

    expect(shell.sent.filter((m) => m.type === 'inc.channel.close')).toEqual([
      { type: 'inc.channel.close', channelId: 'arriving' },
    ]);

    const delivered: string[] = [];
    onOpened((handle) => delivered.push(handle.id));
    expect(delivered).toHaveLength(100);
    expect(delivered[0]).toBe('retained-0');
    expect(delivered).not.toContain('arriving');
  });

  it('delivers retained events in order when the handler attaches below the limit', () => {
    handleIncMessage({ type: 'inc.channel.opened', channelId: 'steady', peer: 'peer' });
    for (let sequence = 0; sequence < 100; sequence++) channelEvent('steady', sequence);
    const events: number[] = [];
    onOpened((handle) => handle.on((event) => events.push((event.payload as { sequence: number }).sequence)));

    expect(events).toEqual(Array.from({ length: 100 }, (_, index) => index));
    expect(shell.sent.some((m) => m.type === 'inc.channel.close')).toBe(false);
  });
});
