import { describe, expect, it } from 'vitest';
import { knownEnvelopeTypes, validateEnvelope } from './envelope.js';

const result = { type: 'flow.pull.result', flowId: 'v', id: 'a' };

describe('NAP-FLOW processor envelopes', () => {
  it('distinguishes shell-only carriers from guest traffic, including bidirectional signals', () => {
    const types = knownEnvelopeTypes().filter(type => type.startsWith('flow.')).sort();
    expect(types).toEqual(['flow.cancel', 'flow.close', 'flow.closed', 'flow.opened', 'flow.pull', 'flow.pull.result', 'flow.signal']);
    for (const type of ['flow.cancel', 'flow.closed', 'flow.opened', 'flow.pull']) {
      expect(validateEnvelope({ type }).errors[0].code).toBe('inbound-type-emitted');
    }
    for (const message of [
      { type: 'flow.close', flowId: 'v' },
      { type: 'flow.signal', flowId: 'v', payload: null },
      { ...result, payload: false, extra: true },
      { ...result, payload: { samples: new Float32Array([NaN, -0]) } },
      { ...result, error: 'frame unavailable' },
    ]) expect(validateEnvelope(message).ok).toBe(true);
  });

  it.each([
    result, { ...result, payload: undefined }, { ...result, payload: null, error: 'both' },
    { ...result, error: '' }, { ...result, error: null }, { ...result, id: '', payload: null },
    { type: 'flow.signal', flowId: 'v' }, { type: 'flow.signal', flowId: 'v', payload: Infinity },
    { type: 'flow.close', flowId: '' }, { type: 'flow.close' },
  ])('rejects malformed control or payload %#', message => {
    expect(validateEnvelope(message).ok).toBe(false);
  });

  it('distinguishes local resource exhaustion from malformed payloads', () => {
    const verdict = validateEnvelope({ ...result, payload: Array(65_536).fill(null) });
    expect(verdict.errors[0].code).toBe('flow-payload-limit');
  });
});
