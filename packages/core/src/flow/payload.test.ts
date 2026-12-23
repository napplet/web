import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { inspectFlowPayload } from './payload.js';

describe('NAP-FLOW payloads on the Web projection', () => {
  it('charges escaped text, lists and records without changing shared references', () => {
    const shared = { label: 'a"\\\b\f\n\r\t\u0001 € 🍏 é \udc00 \ud800' };
    const value = [null, true, false, 1, -3.1, [], {}, shared, shared, { nested: [Object.create(null)] }];
    const count = vi.fn();
    expect(inspectFlowPayload(value, [], count)).toBe('ok');
    expect(count).toHaveBeenCalledWith(new TextEncoder().encode(JSON.stringify(value)).length, undefined);
  });

  it('counts entire stores once across overlapping views and reports all reachable stores', () => {
    const a = new ArrayBuffer(32);
    const b = new ArrayBuffer(0);
    const count = vi.fn();
    const payload = [a, new Float32Array(a, 4, 2), new BigUint64Array(a), new BigInt64Array(a), b];
    expect(inspectFlowPayload(payload, [a], count)).toBe('ok');
    expect(count).toHaveBeenCalledWith(32 + 2 + 4, new Set([a, b]));
    expect(a.byteLength).toBe(32);
  });

  it('charges one backing store once and reports its identity even for foreign views', () => {
    const view: Float32Array<ArrayBuffer> = runInNewContext('new Float32Array(new ArrayBuffer(32), 4, 2)');
    const store = view.buffer;
    const payload = [view, store, view.subarray(1)];
    expect(inspectFlowPayload(payload, [store])).toBe('ok');
    expect(inspectFlowPayload(payload, [new ArrayBuffer(32)])).toBe('invalid');
    const count = vi.fn((_bytes: number, stores?: ReadonlySet<ArrayBuffer>) => stores?.has(store));
    expect(inspectFlowPayload(payload, [store], count)).toBe('ok');
    expect(count).toHaveBeenCalledWith(32 + 2 + 2, new Set([store]));
    expect(count).toHaveReturnedWith(true);
    expect(view.byteOffset).toBe(4);
    expect(store.byteLength).toBe(32);
  });

  it('keeps encounter order across aliases and transfer subsets', () => {
    const a = new ArrayBuffer(1);
    const b = new ArrayBuffer(2);
    const c = new ArrayBuffer(3);
    const payload = [a, b, new Uint8Array(b), c, a];
    for (const list of [[b], [c, a], [b, a, c]]) {
      const count = vi.fn((_bytes: number, stores?: ReadonlySet<ArrayBuffer>) => Array.from(stores ?? []));
      expect(inspectFlowPayload(payload, list, count)).toBe('ok');
      expect(count).toHaveBeenCalledWith(6 + 2 + 4, new Set([a, b, c]));
      expect(count).toHaveReturnedWith([a, b, c]);
    }
    const count = vi.fn();
    for (const list of [[b, b], [c, b, c], [c, a, new ArrayBuffer(2)]]) {
      expect(inspectFlowPayload(payload, list, count)).toBe('invalid');
    }
    expect(count).not.toHaveBeenCalled();
  });

  it('requires an array and reads the transfer count once', () => {
    const a = new ArrayBuffer(1);
    const b = new ArrayBuffer(2);
    expect(Reflect.apply(inspectFlowPayload, null, [a, new Set([a])])).toBe('invalid');
    let reads = 0;
    const list = new Proxy([b, a], {
      get(target, key) {
        if (key === 'length' && ++reads > 1) throw new Error('transfer count changed');
        return Reflect.get(target, key);
      },
    });
    expect(inspectFlowPayload([a, b], list)).toBe('ok');
    expect(reads).toBe(1);
    for (const length of [-1, 0.5, NaN, Infinity]) {
      const malformed = new Proxy([a], {
        get: (target, key) => key === 'length' ? length : Reflect.get(target, key),
      });
      expect(inspectFlowPayload([a, b], malformed)).toBe('invalid');
    }
  });

  it('detects cycles below the root while counting each repeated branch', () => {
    const leaf = { value: '🌱' };
    const branch = { leaf };
    const payload = [branch, [leaf, branch], branch, leaf];
    const count = vi.fn();
    expect(inspectFlowPayload(payload, undefined, count)).toBe('ok');
    expect(count).toHaveBeenCalledWith(new TextEncoder().encode(JSON.stringify(payload)).length, undefined);
    const loop: unknown[] = [];
    loop.push({ next: [loop] });
    expect(inspectFlowPayload({ nested: { loop } })).toBe('invalid');
  });

  it('checks intrinsic view and store brands even with shadowed properties', () => {
    const a = new ArrayBuffer(64);
    const view = new Float32Array(a, 4, 4);
    Object.defineProperty(view, 'buffer', { value: new ArrayBuffer(1) });
    Object.defineProperty(a, 'byteLength', { value: 1 });
    expect(inspectFlowPayload(view, [view.buffer])).toBe('invalid');
    const count = vi.fn();
    expect(inspectFlowPayload(view, [a], count)).toBe('ok');
    expect(count).toHaveBeenCalledWith(64, new Set([a]));
  });

  it('refuses holes, cycles, extra array keys and non-data fields without evaluating getters', () => {
    const loop: unknown[] = [];
    loop.push(loop);
    const read = vi.fn();
    const getter = Object.defineProperty({}, 'key', { enumerable: true, get: read });
    const symbol = { [Symbol('hidden')]: true };
    const hidden = Object.defineProperty({}, 'hidden', { value: 1 });
    for (const value of [loop, new Array(1), Object.assign([0], { extra: 1 }), getter, symbol, hidden]) {
      expect(inspectFlowPayload(value)).toBe('invalid');
    }
    expect(read).not.toHaveBeenCalled();
  });

  it('rejects non-finite scalars, capabilities and values outside the FLOW profile', () => {
    const channel = new MessageChannel();
    const shared = new SharedArrayBuffer(4);
    const excluded = [
      NaN, -Infinity, Infinity, undefined, Symbol(), 1n, () => 1, new Date(), new Set(), new Map(),
      /a/, new Error('test'), new DataView(new ArrayBuffer(2)), shared, new Uint8Array(shared), channel.port1,
    ];
    try {
      for (const item of excluded) expect(inspectFlowPayload({ item })).toBe('invalid');
    } finally {
      channel.port1.close();
      channel.port2.close();
    }
  });

  it('validates transfer lists atomically, including attached empty and detached stores', () => {
    const a = new ArrayBuffer(8);
    const b = new ArrayBuffer(3);
    const detached = new ArrayBuffer(0);
    const empty = structuredClone(detached, { transfer: [detached] });
    expect(inspectFlowPayload(empty, [empty])).toBe('ok');
    expect(inspectFlowPayload(detached)).toBe('invalid');
    const count = vi.fn();
    for (const list of [[a, a], [new ArrayBuffer(3)], [a, detached], [a, b, empty]]) {
      expect(inspectFlowPayload([a, b], list, count)).toBe('invalid');
    }
    expect(count).not.toHaveBeenCalled();
    expect([a.byteLength, b.byteLength]).toEqual([8, 3]);
    expect(inspectFlowPayload([a, b], [a, b])).toBe('ok');
  });

  it('limits total visits, depth and store bytes before accepting a handoff', () => {
    expect(inspectFlowPayload(Array(65_536).fill(0))).toBe('overloaded');
    let value: unknown = 0;
    for (let i = 0; i < 32; i++) value = [value];
    expect(inspectFlowPayload(value)).toBe('ok');
    expect(inspectFlowPayload([value])).toBe('overloaded');
    expect(inspectFlowPayload(new ArrayBuffer(256 * 1024 * 1024 + 1))).toBe('overloaded');
  });
});

it('accounts for surrounding text and container syntax at the aggregate byte limit', () => {
  const block = new ArrayBuffer(256 * 1024 * 1024 - 12);
  for (const value of [[block, 12345678, 'a'], [block, 12345678, []], [block, 123, { a: 0 }]]) {
    expect(inspectFlowPayload(value)).toBe('overloaded');
  }
  expect(inspectFlowPayload([block, 123, null])).toBe('ok');
});

it('accepts plain records from another realm and refuses resizable stores or custom prototypes', () => {
  expect(inspectFlowPayload(runInNewContext('({ view: new Uint16Array(2) })'))).toBe('ok');
  expect(inspectFlowPayload(Reflect.construct(ArrayBuffer, [4, { maxByteLength: 16 }]))).toBe('invalid');
  expect(inspectFlowPayload(Object.create(Object.create(null)))).toBe('invalid');
  expect(inspectFlowPayload(Object.create(Object.assign(Object.create(null), { constructor: Date })))).toBe('invalid');
});
