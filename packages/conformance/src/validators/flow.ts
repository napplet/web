import { inspectFlowPayload } from '@napplet/core';
import type { EnvelopeError } from './envelope-types.js';

/**
 * Apply the NAP-FLOW guest schemas after validating required carrier fields.
 * @param type - Guest-emittable FLOW discriminant.
 * @param record - The received envelope.
 * @param errors - Destination for field errors.
 * @example
 * validateFlowRequest('flow.signal', { flowId: 'v', payload: null }, []);
 */
export function validateFlowRequest(type: string, record: Record<string, unknown>, errors: EnvelopeError[]): void {
  if (record.flowId === '') errors.push({ code: 'wrong-type', field: 'flowId', message: 'A flow id must be nonempty' });
  if (type === 'flow.close') return;
  if (type === 'flow.pull.result') {
    if (record.id === '') errors.push({ code: 'wrong-type', field: 'id', message: 'A pull id must be nonempty' });
    const error = Object.hasOwn(record, 'error');
    if (Object.hasOwn(record, 'payload') === error) {
      errors.push({ code: error ? 'forbidden-field' : 'missing-field', field: 'payload', message: 'A result requires exactly one of payload or error' });
      return;
    }
    if (error) {
      if (typeof record.error !== 'string' || record.error.length === 0) {
        errors.push({ code: 'wrong-type', field: 'error', message: 'A failure requires a nonempty error string' });
      }
      return;
    }
  }
  const verdict = inspectFlowPayload(record.payload);
  if (verdict === 'overloaded') {
    errors.push({ code: 'flow-payload-limit', field: 'payload', message: 'Payload exceeds the local FLOW limits' });
  } else if (verdict === 'invalid') {
    errors.push({ code: 'wrong-type', field: 'payload', message: 'Expected a FlowValue' });
  }
}
