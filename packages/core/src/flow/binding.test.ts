import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { createFlow, flowBindingSource } from './binding.js';
import type { FlowBinding, FlowCloseReason, FlowHandle, FlowOutboundMessage, FlowPost, FlowPull, FlowScheduler } from './types.js';

const opened = { type: 'flow.opened', flowId: 'v', format: 'example.thumbnail', ticksPerSecond: 25, capacity: 2 };
const pull = { type: 'flow.pull', flowId: 'v', id: 'a', start: 20, length: 1, payload: null };
const cancel = { type: 'flow.cancel', flowId: 'v', pullId: 'a', reason: 'expired' };
const signal = { type: 'flow.signal', flowId: 'v', payload: { width: 96 } };
const closed = { type: 'flow.closed', flowId: 'v', reason: 'revoked' };
const close = { type: 'flow.close', flowId: 'v' };

function endpoint(post?: FlowPost) {
  const sent: FlowOutboundMessage[] = [];
  const binding = createFlow(post ?? ((message, transfer) => {
    sent.push(structuredClone(message, { transfer: [...transfer ?? []] }));
  }));
  let flow!: FlowHandle;
  binding.api.onOpened(handle => { flow = handle; });
  binding.receive(opened);
  return { ...binding, flow, sent };
}

describe('NAP-FLOW processor binding', () => {
  it('keeps operation-shaped records and URLs inert across signals and results', () => {
    const { flow, receive, sent } = endpoint();
    const input = {
      type: 'resource.bytes',
      url: 'https://example.invalid/inert',
      nested: { method: 'sign_event', params: ['opaque'] },
    };
    const seen = vi.fn();
    flow.onSignal(seen);
    flow.onPull(item => { flow.reply(item.id, item.payload); });
    receive({ ...signal, payload: input });
    receive({ ...pull, payload: input });
    expect(seen).toHaveBeenCalledExactlyOnceWith(input);
    expect(sent).toEqual([{ type: 'flow.pull.result', flowId: 'v', id: 'a', payload: input }]);
  });

  it('handles the draft thumbnail trace, reordering results and cancelling a racing pull', () => {
    const { flow, receive, sent } = endpoint();
    const seen: FlowPull[] = [];
    const cancelled = vi.fn();
    const status = vi.fn();
    flow.onPull(item => seen.push(item));
    flow.onCancel(cancelled);
    flow.onSignal(status);
    expect(flow).toMatchObject({ flowId: 'v', format: 'example.thumbnail', ticksPerSecond: 25, capacity: 2 });
    expect(Object.isFrozen(flow)).toBe(true);
    receive(signal);
    receive(pull);
    receive({ ...pull, id: 'b', start: 21, extra: true });
    expect(status).toHaveBeenCalledWith({ width: 96 });
    expect(seen).toEqual([{ id: 'a', start: 20, length: 1, payload: null }, { id: 'b', start: 21, length: 1, payload: null }]);
    expect(flow.reply('b', { luma: 0.42 })).toBe(true);
    expect(flow.reply('b', 0)).toBe(false);
    receive(cancel);
    receive(cancel);
    expect(cancelled).toHaveBeenCalledExactlyOnceWith({ pullId: 'a', reason: 'expired' });
    expect(flow.reply('a', { luma: 0.53 })).toBe(false);
    receive({ ...pull, id: 'c' });
    expect(flow.fail('c', '')).toBe(false);
    expect(flow.fail('c', 'frame unavailable')).toBe(true);
    expect(flow.fail('c', 'late')).toBe(false);
    expect(flow.close()).toBe(true);
    expect(flow.close()).toBe(false);
    expect(sent).toEqual([
      { type: 'flow.pull.result', flowId: 'v', id: 'b', payload: { luma: 0.42 } },
      { type: 'flow.pull.result', flowId: 'v', id: 'c', error: 'frame unavailable' },
      close,
    ]);
  });

  it('retains the opening, suppresses cancelled undelivered work and drains each kind in order', () => {
    const { api, receive } = createFlow(() => undefined);
    const events: unknown[] = [];
    receive(opened);
    receive(signal);
    receive({ ...signal, payload: false });
    receive(pull);
    receive(cancel);
    receive({ ...pull, id: 'b' });
    const off = api.onOpened(flow => {
      flow.onCancel(event => events.push(event));
      flow.onSignal(event => events.push(event));
      flow.onPull(event => events.push(event.id));
      receive({ ...cancel, pullId: 'b', reason: 'cancelled' });
    });
    off();
    receive({ ...opened, flowId: 'w' });
    expect(events).toEqual([{ width: 96 }, false, 'b', { pullId: 'b', reason: 'cancelled' }]);
  });

  it('drains delayed cancellations, unhooks subscribers and cancels outstanding work on close', () => {
    const { flow, receive, sent } = endpoint();
    const calls: unknown[] = [];
    const off = flow.onPull(item => calls.push(item.id));
    receive(pull);
    off();
    receive(cancel);
    flow.onCancel(event => calls.push(event.reason));
    receive({ ...pull, id: 'b' });
    const offClosed = flow.onClosed(() => calls.push('removed'));
    offClosed();
    receive(closed);
    receive(pull);
    receive(closed);
    flow.onClosed(reason => calls.push(reason));
    flow.onPull(item => calls.push(item.id));
    expect(flow.signal(null)).toBe(false);
    expect(flow.reply('b', null)).toBe(false);
    expect(calls).toEqual(['a', 'expired', 'revoked']);
    expect(sent).toEqual([]);
  });

  it('allows independent sessions, suppresses stale opens and revokes each reachable handle once', () => {
    const left = endpoint();
    const right = endpoint();
    const received = vi.fn();
    left.flow.onClosed(received);
    left.receive(pull);
    right.receive(pull);
    left.dispose();
    left.dispose();
    left.receive(opened);
    expect(left.flow.reply('a', null)).toBe(false);
    expect(right.flow.reply('a', null)).toBe(true);
    expect(received).toHaveBeenCalledExactlyOnceWith('revoked');
    const pending = createFlow(() => undefined);
    pending.receive(opened);
    pending.receive(closed);
    pending.api.onOpened(received);
    expect(received).toHaveBeenCalledTimes(1);
  });

  it('keeps credits intact across invalid sends and transfers only reachable stores once', () => {
    const { flow, receive, sent } = endpoint();
    receive(pull);
    const bytes = new ArrayBuffer(16);
    const other = new ArrayBuffer(8);
    const view = new Float32Array(bytes, 4, 2);
    new Uint32Array(bytes).set([1, 0x7fa00023, 0x80000000, 4]);
    const payload = { view, alias: new Uint8Array(bytes), also: view };
    expect(() => flow.reply('a', payload, { transfer: [bytes, other] })).toThrow(TypeError);
    expect(() => flow.reply('a', payload, { transfer: [bytes, bytes] })).toThrow(TypeError);
    expect(() => flow.reply('a', NaN)).toThrow(TypeError);
    expect(bytes.byteLength).toBe(16);
    expect(sent).toEqual([]);
    expect(flow.signal(payload)).toBe(true);
    expect(flow.reply('a', payload, { transfer: [bytes] })).toBe(true);
    expect(bytes.byteLength).toBe(0);
    expect(flow.reply('a', payload)).toBe(false);
    expect(sent).toHaveLength(2);
    for (const message of sent) {
      if (!('payload' in message)) throw new Error('Missing output');
      const output = message.payload as typeof payload;
      expect(output.also).toBe(output.view);
      expect(output.view.buffer).toBe(output.alias.buffer);
      expect(output.view).toBeInstanceOf(Float32Array);
      expect(output.view.byteOffset).toBe(4);
      expect([...new Uint32Array(output.alias.buffer)]).toEqual([1, 0x7fa00023, 0x80000000, 4]);
    }
  });

  it('restores a locally refused credit and terminates on transport loss', () => {
    const post = vi.fn<FlowPost>()
      .mockReturnValueOnce(false)
      .mockImplementationOnce(() => { throw new DOMException('bad data', 'DataCloneError'); })
      .mockImplementation(() => { throw new Error('unavailable'); });
    const { flow, receive } = endpoint(post);
    receive(pull);
    expect(flow.reply('a', 1)).toBe(false);
    expect(() => flow.reply('a', 2)).toThrow('bad data');
    expect(flow.reply('a', 3)).toBe(false);
    const reasons = vi.fn();
    flow.onClosed(reasons);
    expect(reasons).toHaveBeenCalledWith('failed');
    expect(post).toHaveBeenCalledTimes(4);
  });

  it('stops delivery to later callbacks if a listener closes during a pull', () => {
    const { flow, receive } = endpoint();
    const later = vi.fn();
    flow.onPull(() => { flow.close(); });
    flow.onPull(later);
    receive(pull);
    expect(later).not.toHaveBeenCalled();
  });

  it('ignores unknown traffic and recognizes safe clock boundaries', () => {
    const { flow, receive } = endpoint();
    for (const unknown of [null, 1, [], {}, { ...pull, flowId: 'x' }, { ...pull, type: 'flow.unknown' }, cancel]) receive(unknown);
    receive({ ...pull, length: Number.MAX_SAFE_INTEGER, start: 0 });
    expect(flow.reply('a', false)).toBe(true);
    receive({ ...pull, start: Number.MAX_SAFE_INTEGER - 1, id: 'b' });
    expect(flow.reply('b', null)).toBe(true);
  });

  it.each([
    { ...pull, start: -1 }, { ...pull, start: 1.5 }, { ...pull, start: '1' },
    { ...pull, length: 0 }, { ...pull, start: Number.MAX_SAFE_INTEGER },
    { ...pull, id: '' }, { ...pull, payload: undefined }, { ...signal, payload: Symbol() },
    { ...cancel, pullId: '' }, { ...cancel, reason: 'wrong' }, { ...closed, reason: 'wrong' },
    opened, close, { ...pull, type: 'flow.pull.result' },
  ])('retires a live flow on invalid traffic %#', message => {
    const { flow, receive, sent } = endpoint();
    const reason = vi.fn();
    flow.onClosed(reason);
    receive(message);
    receive(message.type === 'flow.opened' ? close : message);
    expect(reason).toHaveBeenCalledExactlyOnceWith('invalid');
    expect(sent).toEqual([close]);
  });

  it('refuses malformed openings and prevents oversubscription or repeated live ids', () => {
    const post = vi.fn<FlowPost>();
    const instance = createFlow(post);
    for (const change of [{ ticksPerSecond: 0 }, { capacity: 1.5 }, { format: '' }, { capacity: 1025 }]) {
      instance.receive({ ...opened, ...change });
    }
    expect(post).toHaveBeenCalledTimes(4);
    for (const id of ['a', 'c']) {
      const { flow, receive } = endpoint();
      receive(pull);
      receive({ ...pull, id: 'b' });
      receive({ ...pull, id });
      const reason = vi.fn();
      flow.onClosed(reason);
      expect(reason).toHaveBeenCalledWith('invalid');
    }
  });

  it('bounds unclaimed flows, buffered controls and delayed work without per-second throttling', () => {
    const post = vi.fn<FlowPost>();
    const binding = createFlow(post);
    for (let i = 0; i <= 256; i++) binding.receive({ ...opened, flowId: String(i) });
    expect(post).toHaveBeenCalledExactlyOnceWith({ type: 'flow.close', flowId: '256' });
    binding.dispose();
    const { flow, receive } = endpoint();
    const reason = vi.fn();
    flow.onClosed(reason);
    for (let i = 0; i <= 1024; i++) receive(signal);
    expect(reason).toHaveBeenCalledWith('overloaded');
    const active = endpoint();
    active.flow.onPull(item => { active.flow.reply(item.id, 0); });
    for (let i = 0; i < 2048; i++) active.receive({ ...pull, id: String(i) });
    expect(active.sent).toHaveLength(2048);
  });

  it('renders an embeddable expression independent of bundler symbols and ambient bootstraps', () => {
    const factory: typeof createFlow = runInNewContext(flowBindingSource());
    const post = vi.fn<FlowPost>();
    const { api, receive } = factory(post);
    api.onOpened(flow => flow.onPull(item => { flow.reply(item.id, item.payload); }));
    receive(opened);
    receive({ ...pull, payload: { bytes: new Uint8Array([0, 255]) } });
    expect(post).toHaveBeenCalledExactlyOnceWith({
      type: 'flow.pull.result', flowId: 'v', id: 'a', payload: { bytes: new Uint8Array([0, 255]) },
    }, undefined);
  });
});

describe('private-port task isolation', () => {
  it('batches a burst in one task and clears queued work on disposal', () => {
    const tasks: Array<() => void> = [];
    const post = vi.fn<FlowPost>();
    const binding = createFlow(post, drain => { tasks.push(drain); });
    const pulls = vi.fn();
    const reason = vi.fn();
    binding.api.onOpened(flow => {
      flow.onPull(pulls);
      flow.onClosed(reason);
    });
    binding.receive(opened);
    binding.receive(pull);
    expect(tasks).toHaveLength(1);
    expect(pulls).not.toHaveBeenCalled();
    tasks[0]();
    expect(pulls).toHaveBeenCalledExactlyOnceWith({ id: 'a', start: 20, length: 1, payload: null });
    binding.receive({ ...pull, id: 'b' });
    binding.dispose();
    tasks[1]();
    binding.receive(opened);
    expect(tasks).toHaveLength(2);
    expect(pulls).toHaveBeenCalledTimes(1);
    expect(reason).toHaveBeenCalledExactlyOnceWith('revoked');
  });

  it('isolates overflow to the affected flow, retaining the order of other traffic', () => {
    let drain!: () => void;
    const post = vi.fn<FlowPost>();
    const binding = createFlow(post, task => { drain = task; });
    const reasons = vi.fn();
    const signals = vi.fn();
    binding.api.onOpened(flow => {
      flow.onSignal(signals);
      flow.onClosed(reasons);
    });
    binding.receive(opened);
    binding.receive({ ...opened, flowId: 'w' });
    drain();
    for (let i = 0; i < 1024; i++) binding.receive({ ...signal, flowId: 'w', payload: i });
    binding.receive({ type: 'flow.unknown', flowId: 'w' });
    binding.receive(signal);
    binding.receive(signal);
    binding.receive({ ...opened, flowId: 'lost' });
    binding.receive({ ...signal, flowId: 'stale' });
    drain();
    expect(signals).toHaveBeenCalledTimes(1024);
    expect(signals).toHaveBeenLastCalledWith(1023);
    expect(reasons).toHaveBeenCalledExactlyOnceWith('overloaded');
    expect(post.mock.calls).toEqual([[close], [{ ...close, flowId: 'lost' }]]);
  });

  it('uses no guest-overridable collection or descriptor methods on the port stack', () => {
    const context = runInNewContext(`
      (() => {
        let drain;
        const binding = (${flowBindingSource()})(() => {}, task => { drain = task; });
        const seen = [];
        binding.api.onOpened(handle => seen.push(handle.flowId));
        const getOwn = Object.getOwnPropertyDescriptor, push = Array.prototype.push, get = Map.prototype.get;
        const poisoned = () => { throw Error('private task entered user code'); };
        Object.getOwnPropertyDescriptor = Array.prototype.push = Map.prototype.get = poisoned;
        binding.receive({ type: 'flow.opened', flowId: 'v', capacity: 1, ticksPerSecond: 25, format: 'example.thumbnail' });
        Object.getOwnPropertyDescriptor = getOwn; Array.prototype.push = push; Map.prototype.get = get;
        drain();
        return seen;
      })()
    `);
    expect(context).toEqual(['v']);
  });

  it.each([
    ['createFlow', createFlow],
    ['flowBindingSource', (post: FlowPost, schedule?: FlowScheduler) => {
      const factory: typeof createFlow = runInNewContext(flowBindingSource());
      return factory(post, schedule);
    }],
  ] as const)('retires saturated deferred flows without losing terminals through %s', (_name, factory) => {
    let drain!: () => void;
    const sent: FlowOutboundMessage[] = [];
    const binding: FlowBinding = factory(message => { sent.push(message); }, task => { drain = task; });
    const closed = new Map<string, FlowCloseReason[]>();
    const signals = vi.fn();
    binding.api.onOpened(flow => {
      const reasons: FlowCloseReason[] = [];
      closed.set(flow.flowId, reasons);
      flow.onClosed(reason => { reasons.push(reason); });
      flow.onSignal(signals);
    });

    for (let index = 0; index < 256; index++) {
      const flowId = String(index);
      binding.receive({ ...opened, flowId });
      for (let signalIndex = 0; signalIndex < 3; signalIndex++) {
        binding.receive({ ...signal, flowId, payload: signalIndex });
      }
    }
    binding.receive({ ...signal, flowId: '0', payload: 'overload-before-close' });
    for (let index = 0; index < 256; index++) {
      binding.receive({ type: 'flow.closed', flowId: String(index), reason: 'revoked' });
    }
    for (let index = 0; index < 512; index++) {
      const flowId = `overflow-${index}`;
      binding.receive({ ...opened, flowId });
      binding.receive({ type: 'flow.closed', flowId, reason: 'revoked' });
    }
    binding.receive({ ...opened, flowId: 'undeliverable' });
    drain();

    expect(closed.size).toBe(256);
    for (let index = 0; index < 256; index++) {
      expect(closed.get(String(index))).toEqual(['revoked']);
    }
    expect(signals).not.toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'flow.close', flowId: 'undeliverable' }]);
  });

  it.each([
    ['createFlow', createFlow],
    ['flowBindingSource', (post: FlowPost, schedule?: FlowScheduler) => {
      const factory: typeof createFlow = runInNewContext(flowBindingSource());
      return factory(post, schedule);
    }],
  ] as const)('releases deferred work as failed and defaults to revoked through %s', (_name, factory) => {
    const tasks: Array<() => void> = [];
    const binding = factory(() => undefined, task => { tasks.push(task); });
    const pulls = vi.fn();
    const signals = vi.fn();
    const closed = vi.fn();
    let flow!: FlowHandle;
    binding.api.onOpened(handle => {
      flow = handle;
      handle.onPull(pulls);
      handle.onSignal(signals);
      handle.onClosed(closed);
    });

    binding.receive(opened);
    tasks.shift()!();
    binding.receive(pull);
    binding.receive(signal);
    binding.dispose('failed');
    tasks.shift()!();
    flow.onClosed(closed);

    expect(pulls).not.toHaveBeenCalled();
    expect(signals).not.toHaveBeenCalled();
    expect(closed).toHaveBeenNthCalledWith(1, 'failed');
    expect(closed).toHaveBeenNthCalledWith(2, 'failed');
    expect(flow.reply('a', null)).toBe(false);
    expect(flow.signal(null)).toBe(false);
    binding.dispose('failed');
    expect(closed).toHaveBeenCalledTimes(2);

    const defaultBinding = factory(() => undefined);
    const defaultClosed = vi.fn();
    defaultBinding.api.onOpened(handle => { handle.onClosed(defaultClosed); });
    defaultBinding.receive({ ...opened, flowId: 'default' });
    defaultBinding.dispose();
    expect(defaultClosed).toHaveBeenCalledExactlyOnceWith('revoked');
  });

  it.each([
    ['createFlow', createFlow],
    ['flowBindingSource', (post: FlowPost, schedule?: FlowScheduler) => {
      const factory: typeof createFlow = runInNewContext(flowBindingSource());
      return factory(post, schedule);
    }],
  ] as const)('keeps the first queued terminal through failed disposal in %s', (_name, factory) => {
    const tasks: Array<() => void> = [];
    const post = vi.fn<FlowPost>();
    const binding = factory(post, task => { tasks.push(task); });
    const pulls = vi.fn();
    const signals = vi.fn();
    const closed = vi.fn();
    let flow!: FlowHandle;
    binding.api.onOpened(handle => {
      flow = handle;
      handle.onPull(pulls);
      handle.onSignal(signals);
      handle.onClosed(closed);
    });

    binding.receive(opened);
    tasks.shift()!();
    binding.receive(pull);
    binding.receive(signal);
    binding.receive({ type: 'flow.closed', flowId: 'v', reason: 'overloaded' });
    binding.receive({ type: 'flow.closed', flowId: 'v', reason: 'failed' });
    binding.dispose('failed');
    tasks.shift()!();
    flow.onClosed(closed);

    expect(pulls).not.toHaveBeenCalled();
    expect(signals).not.toHaveBeenCalled();
    expect(closed).toHaveBeenNthCalledWith(1, 'overloaded');
    expect(closed).toHaveBeenNthCalledWith(2, 'overloaded');
    expect(flow.reply('a', null)).toBe(false);
    expect(flow.signal(null)).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps the first explicit terminal retained beyond the deferred queue limit', () => {
    const tasks: Array<() => void> = [];
    const binding = createFlow(() => undefined, task => { tasks.push(task); });
    const closed = vi.fn();
    binding.api.onOpened(flow => { flow.onClosed(closed); });

    binding.receive(opened);
    tasks.shift()!();
    for (let index = 0; index < 1024; index++) binding.receive({ ...signal, payload: index });
    binding.receive({ type: 'flow.closed', flowId: 'v', reason: 'overloaded' });
    binding.receive({ type: 'flow.closed', flowId: 'v', reason: 'failed' });
    binding.dispose('failed');
    tasks.shift()!();

    expect(closed).toHaveBeenCalledExactlyOnceWith('overloaded');
  });
});

describe('FLOW refusal and teardown under load', () => {
  it('keeps listener failures local and supports a late close unsubscription', () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    try {
      const { flow, receive } = endpoint();
      const fail = new Error('processor error');
      const observed = vi.fn();
      flow.onSignal(() => { throw fail; });
      flow.onSignal(observed);
      receive(signal);
      expect(observed).toHaveBeenCalledExactlyOnceWith(signal.payload);
      expect(report).toHaveBeenCalledExactlyOnceWith(fail);
      flow.close();
      flow.onClosed(observed)();
      expect(observed).toHaveBeenLastCalledWith('closed');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects a malformed local transfer and rechecks work after reading options', () => {
    const { flow, receive, sent } = endpoint();
    receive(pull);
    expect(() => Reflect.apply(flow.signal, flow, [null, { transfer: new Set() }])).toThrow(TypeError);
    expect(() => flow.reply('a', Array(65_536).fill(null))).toThrow(RangeError);
    const accepted = flow.reply('a', null, { get transfer() { receive(cancel); return []; } });
    expect(accepted).toBe(false);
    expect(sent).toEqual([]);
  });

  it('refuses a signal without touching an independent result slot', () => {
    const post = vi.fn<FlowPost>()
      .mockReturnValueOnce(false)
      .mockImplementationOnce(() => { throw new DOMException('uncloneable', 'DataCloneError'); })
      .mockReturnValue(true);
    const { flow, receive } = endpoint(post);
    receive(pull);
    expect(flow.signal(0)).toBe(false);
    expect(() => flow.signal(0)).toThrow('uncloneable');
    expect(flow.reply('a', true)).toBe(true);
  });

  it('bounds retained pulls and cancellation notices while allowing active subscribers to keep up', () => {
    const waiting = endpoint();
    const reason = vi.fn();
    waiting.flow.onClosed(reason);
    waiting.receive({ ...signal, payload: new ArrayBuffer(256 * 1024 * 1024) });
    waiting.receive(pull);
    expect(reason).toHaveBeenCalledExactlyOnceWith('overloaded');
    const active = endpoint();
    active.flow.onPull(() => undefined);
    for (let i = 0; i <= 1024; i++) {
      active.receive({ ...pull, id: String(i) });
      active.receive({ ...cancel, pullId: String(i) });
    }
    active.flow.onClosed(reason);
    expect(reason.mock.calls).toEqual([['overloaded'], ['overloaded']]);
  });

  it('suppresses work already queued for a flow that overran, even before its first task', () => {
    let run!: () => void;
    const post = vi.fn<FlowPost>();
    const instance = createFlow(post, callback => { run = callback; });
    const onSignal = vi.fn();
    const onClosed = vi.fn();
    instance.api.onOpened(flow => {
      flow.onSignal(onSignal);
      flow.onClosed(onClosed);
    });
    instance.receive(null);
    instance.receive(opened);
    for (let i = 0; i < 1024; i++) instance.receive(signal);
    run();
    expect(onSignal).not.toHaveBeenCalled();
    expect(onClosed).toHaveBeenCalledExactlyOnceWith('overloaded');
    expect(post).toHaveBeenCalledExactlyOnceWith(close);
  });

  it('stops a draining task if its first callback revokes the registration', () => {
    let run!: () => void;
    const post = vi.fn<FlowPost>();
    const instance = createFlow(post, callback => { run = callback; });
    const onClosed = vi.fn();
    instance.api.onOpened(flow => {
      flow.onClosed(onClosed);
      instance.dispose();
    });
    instance.receive(opened);
    for (let i = 0; i < 1024; i++) instance.receive(signal);
    run();
    expect(onClosed).toHaveBeenCalledExactlyOnceWith('revoked');
    expect(post).not.toHaveBeenCalled();
  });
});
