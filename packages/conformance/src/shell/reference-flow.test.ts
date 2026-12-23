import { describe, expect, it, vi } from 'vitest';
import { createFlow, type FlowHandle } from '@napplet/core';
import { createReferenceShell, REFERENCE_ENDPOINT } from './reference-shell.js';

const descriptor = { format: 'example.thumbnail', ticksPerSecond: 25, capacity: 2 };
const endpoint = { ...REFERENCE_ENDPOINT, id: 'processor', domains: ['flow', 'resource', 'identity'] };

function fixture() {
  const shell = createReferenceShell({ now: () => 50 });
  const consumer = { onResult: vi.fn(), onSignal: vi.fn(), onClosed: vi.fn() };
  shell.registerEndpoint(endpoint);
  const control = shell.openFlow(endpoint.id, descriptor, consumer)!;
  const drain = () => shell.takeDeliveries(endpoint.id);
  const reply = (result: object) => shell.handleFrom(endpoint, {
    type: 'flow.pull.result', flowId: control.flowId, ...result,
  });
  return { shell, consumer, control, drain, reply };
}

describe('reference FLOW shell', () => {
  it('requires a current registration, host grant and processor grant', () => {
    const consumer = { onResult: vi.fn(), onSignal: vi.fn(), onClosed: vi.fn() };
    const denied = createReferenceShell({ domains: ['identity'] });
    denied.registerEndpoint(endpoint);
    expect(denied.openFlow(endpoint.id, descriptor, consumer)).toBeNull();
    const shell = createReferenceShell();
    expect(shell.openFlow(endpoint.id, descriptor, consumer)).toBeNull();
    shell.registerEndpoint({ ...endpoint, domains: ['identity'] });
    expect(shell.openFlow(endpoint.id, descriptor, consumer)).toBeNull();
    expect(shell.takeDeliveries(endpoint.id)).toEqual([]);
  });

  it('rejects invalid offers and intervals without displacing accepted work', () => {
    const { shell, control, consumer, drain } = fixture();
    for (const change of [{ ticksPerSecond: 0 }, { capacity: 1025 }, { capacity: 0.1 }, { format: '' }]) {
      expect(shell.openFlow(endpoint.id, { ...descriptor, ...change }, consumer)).toBeNull();
    }
    for (const [start, length] of [[-1, 1], [1.5, 1], [1, 0], [Number.MAX_SAFE_INTEGER, 1]]) {
      expect(control.pull(start, length, null)).toBeNull();
    }
    const a = control.pull(20, 1, null);
    const b = control.pull(21, 1, null);
    const unused = new ArrayBuffer(16);
    expect(control.pull(22, 1, unused, { transfer: [unused] })).toBeNull();
    expect(unused.byteLength).toBe(16);
    const { flowId } = control;
    expect(drain()).toEqual([
      { type: 'flow.opened', flowId, ...descriptor },
      { type: 'flow.pull', flowId, id: a, start: 20, length: 1, payload: null },
      { type: 'flow.pull', flowId, id: b, start: 21, length: 1, payload: null },
    ]);
    expect(control.outstanding).toBe(2);
  });

  it('releases capacity before callback, ignores cross-session replies and never inspects late data', () => {
    const { shell, control, consumer, drain, reply } = fixture();
    const a = control.pull(20, 1, null);
    const b = control.pull(21, 1, null);
    drain();
    const data = vi.fn(() => 'late');
    const attempt = { type: 'flow.pull.result', flowId: control.flowId, id: b, get payload() { return data(); } };
    expect(shell.handleFrom({ ...endpoint, id: 'other' }, attempt)).toEqual([]);
    let c: string | null = null;
    consumer.onResult.mockImplementationOnce(() => { c = control.pull(20, 1, null); });
    expect(reply({ id: b, payload: { luma: 0.42 } })).toEqual([]);
    expect(c).toEqual(expect.any(String));
    expect(new Set([a, b, c]).size).toBe(3);
    expect(shell.handleFrom(endpoint, attempt)).toEqual([]);
    expect(control.cancel(a!, 'expired')).toBe(true);
    expect(control.cancel(a!)).toBe(false);
    expect(shell.handleFrom(endpoint, { type: 'flow.pull.result',
      flowId: control.flowId, id: a, get payload() { return data(); } })).toEqual([]);
    expect(data).not.toHaveBeenCalled();
    reply({ id: c, error: 'frame unavailable' });
    expect(consumer.onResult.mock.calls).toEqual([[{ id: b, payload: { luma: 0.42 } }], [{ id: c, error: 'frame unavailable' }]]);
    expect(control.outstanding).toBe(0);
    expect(drain().at(-1)).toEqual({ type: 'flow.cancel', flowId: control.flowId, pullId: a, reason: 'expired' });
  });

  it('hands off views once, takes snapshots by default and rejects the whole invalid operation', () => {
    const { control, drain } = fixture();
    const bytes = new Float32Array([0.25, 0.5, -0, Infinity]);
    const second = new ArrayBuffer(16);
    const value = { view: bytes.subarray(1), alias: bytes };
    expect(() => control.pull(20, 1, value, { transfer: [bytes.buffer, second] })).toThrow(TypeError);
    expect(() => control.signal(value, { transfer: [bytes.buffer, bytes.buffer] })).toThrow(TypeError);
    expect(control.outstanding).toBe(0);
    expect(control.signal(value)).toBe(true);
    bytes[1] = -1;
    expect(control.pull(20, 1, value, { transfer: [bytes.buffer] })).toEqual(expect.any(String));
    expect(bytes.byteLength).toBe(0);
    const [, signal, pull] = drain() as { payload: typeof value }[];
    expect(signal.payload.view[0]).toBe(0.5);
    expect(pull.payload.view[0]).toBe(-1);
    expect(pull.payload.view.buffer).toBe(pull.payload.alias.buffer);
    expect(pull.payload.view.byteOffset).toBe(4);
  });

  it('connects the binding offline and treats nested operations and URLs as opaque data', () => {
    const { control, shell, consumer, drain } = fixture();
    const payload = {
      type: 'resource.bytes', url: 'https://example.invalid/inert',
      nested: { method: 'sign_event', params: ['opaque'] },
    };
    const processor = createFlow(message => {
      for (const response of shell.handleFrom(endpoint, message)) processor.receive(response);
    });
    let handle!: FlowHandle;
    const closed = vi.fn();
    processor.api.onOpened(flow => {
      handle = flow;
      flow.onClosed(closed);
      flow.onSignal(value => { flow.signal(value); });
      flow.onPull(pull => { flow.reply(pull.id, pull.payload); });
    });
    control.signal(payload);
    const id = control.pull(20, 1, payload);
    drain().forEach(processor.receive);
    expect(consumer.onSignal).toHaveBeenCalledExactlyOnceWith(payload);
    expect(consumer.onResult).toHaveBeenCalledExactlyOnceWith({ id, payload });
    expect(shell.records.map(record => record.envelope)).toEqual([
      { type: 'flow.signal', flowId: control.flowId },
      { type: 'flow.pull.result', flowId: control.flowId, id },
    ]);
    expect(handle.close()).toBe(true);
    expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('closed');
    expect(closed).toHaveBeenCalledExactlyOnceWith('closed');
    expect(control.signal(null)).toBe(false);
    expect(control.close()).toBe(false);
  });

  it.each([
    { payload: null, error: 'both' }, {}, { error: '' }, { id: '', payload: null },
    { type: 'flow.pull', payload: null }, { type: 'flow.opened' }, { type: 'flow.signal', payload: NaN },
  ])('retires all work on malformed live traffic %#', body => {
    const { control, consumer, reply, drain } = fixture();
    const id = control.pull(20, 1, null);
    drain();
    expect(reply({ id, ...body })).toEqual([{ type: 'flow.closed', flowId: control.flowId, reason: 'invalid' }]);
    expect(reply({ id, ...body })).toEqual([]);
    expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('invalid');
    expect(control.outstanding).toBe(0);
  });

  it('distinguishes unknown types, overloaded payloads and local processing failure', () => {
    const { control, consumer, reply } = fixture();
    const id = control.pull(20, 1, null);
    expect(reply({ type: 'flow.future', id })).toEqual([]);
    expect(control.outstanding).toBe(1);
    reply({ id, payload: Array(65_536).fill(null) });
    expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('overloaded');
    const second = fixture();
    second.consumer.onSignal.mockImplementationOnce(() => { throw new Error('infrastructure'); });
    second.reply({ type: 'flow.signal', payload: null });
    expect(second.consumer.onClosed).toHaveBeenCalledExactlyOnceWith('failed');
  });

  it('bounds queues and never moves a buffer refused due to overload', () => {
    const { control, consumer, drain } = fixture();
    for (let i = 0; i < 1022; i++) expect(control.signal(i)).toBe(true);
    const bytes = new ArrayBuffer(8);
    expect(control.signal(bytes, { transfer: [bytes] })).toBe(false);
    expect(bytes.byteLength).toBe(8);
    expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('overloaded');
    expect(drain()).toEqual([
      { type: 'flow.opened', flowId: control.flowId, ...descriptor },
      { type: 'flow.closed', flowId: control.flowId, reason: 'overloaded' },
    ]);
  });

  it('discards queued work on termination and never retargets a stale handle', () => {
    const { shell, control, consumer, drain } = fixture();
    control.pull(20, 1, null);
    shell.terminateEndpoint(endpoint.id);
    expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('revoked');
    expect(control.outstanding).toBe(0);
    expect(drain()).toEqual([]);
    expect(shell.registerEndpoint(endpoint)).toBe(false);
    const replacement = { ...endpoint, id: 'new-document' };
    shell.registerEndpoint(replacement);
    const next = shell.openFlow(replacement.id, descriptor, consumer)!;
    expect(control.signal(null)).toBe(false);
    expect(control.pull(20, 1, null)).toBeNull();
    expect(next.flowId).not.toBe(control.flowId);
    expect(next.close('revoked')).toBe(true);
    expect(shell.takeDeliveries(replacement.id).at(-1)).toEqual({ type: 'flow.closed', flowId: next.flowId, reason: 'revoked' });
    shell.reset();
    expect(consumer.onClosed).toHaveBeenCalledTimes(2);
  });
});

it('requires a new pull to chain processors and never routes by a nested or forged address', () => {
  const { control, shell, consumer, drain } = fixture();
  const downstream = { ...endpoint, id: 'downstream' };
  shell.registerEndpoint(downstream);
  const next = shell.openFlow(downstream.id, descriptor, consumer)!;
  shell.takeDeliveries(downstream.id);
  const id = control.pull(0, 1, null);
  drain();
  const payload = { target: downstream.id, type: 'flow.pull', flowId: next.flowId };
  const result = { type: 'flow.pull.result', id, flowId: control.flowId, payload };
  expect(shell.handleFrom({ ...endpoint, catalogId: 'impostor' }, result)).toEqual([]);
  expect(consumer.onResult).not.toHaveBeenCalled();
  expect(shell.handleFrom(endpoint, result)).toEqual([]);
  expect(shell.takeDeliveries(downstream.id)).toEqual([]);
  expect(consumer.onResult).toHaveBeenCalledExactlyOnceWith({ id, payload });
  const nextId = next.pull(0, 1, payload);
  expect(shell.takeDeliveries(downstream.id)).toEqual([
    { type: 'flow.pull', id: nextId, flowId: next.flowId, start: 0, length: 1, payload },
  ]);
});

it('reserves and restores capacity across invalid control, local rejection and reentrant close', () => {
  const { shell, control, consumer } = fixture();
  expect(shell.handleFrom(endpoint, { type: 'flow.signal', payload: 0 })).toEqual([]);
  expect(() => Reflect.apply(control.signal, control, [null, { transfer: 'unexpected' }])).toThrow(TypeError);
  expect(() => control.pull(0, 1, Array(65_536).fill(false))).toThrow(RangeError);
  const next = control.pull(0, 1, null, { get transfer() { control.close(); return []; } });
  expect(next).toBeNull();
  expect(control.outstanding).toBe(0);
  expect(consumer.onClosed).toHaveBeenCalledExactlyOnceWith('closed');
});

it('bounds open flows and completes teardown when a consumer throws', () => {
  const { shell, consumer } = fixture();
  for (let i = 1; i < 256; i++) expect(shell.openFlow(endpoint.id, descriptor, consumer)).not.toBeNull();
  expect(shell.openFlow(endpoint.id, descriptor, consumer)).toBeNull();
  const error = new Error('application closed');
  const report = vi.fn();
  vi.stubGlobal('reportError', report);
  try {
    consumer.onClosed.mockImplementationOnce(() => { throw error; });
    shell.reset();
    expect(consumer.onClosed).toHaveBeenCalledTimes(256);
    expect(report).toHaveBeenCalledExactlyOnceWith(error);
    shell.terminateEndpoint(endpoint.id);
  } finally {
    vi.unstubAllGlobals();
  }
});
