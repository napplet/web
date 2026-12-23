/** Transport-agnostic NAP-FLOW fixture, https://github.com/napplet/naps/pull/170. */
import {
  inspectFlowPayload,
  type FlowCancelReason, type FlowCloseReason, type FlowDescriptor, type FlowInboundMessage,
  type FlowResult, type FlowTransferOptions, type FlowValue,
} from '@napplet/core';
import { ENVELOPE_SPECS, validateEnvelope, type EnvelopeVerdict } from '../validators/envelope.js';
import type { EndpointRegistry } from './reference-endpoints.js';
import type { ReferenceEndpoint } from './reference-responses.js';

/** Local application callbacks. A result retires its credit before notification. */
export interface ReferenceFlowConsumer {
  onResult(result: FlowResult): void;
  onSignal(payload: FlowValue): void;
  onClosed(reason: FlowCloseReason): void;
}

/** Shell-side control of one registered processor. Drain deliveries with takeDeliveries. */
export interface ReferenceFlow extends FlowDescriptor {
  readonly outstanding: number;
  pull(start: number, length: number, payload: FlowValue, options?: FlowTransferOptions): string | null;
  cancel(id: string, reason?: FlowCancelReason): boolean;
  signal(payload: FlowValue, options?: FlowTransferOptions): boolean;
  close(reason?: FlowCloseReason): boolean;
}

interface Session {
  live: Map<string, Stream>;
  queue: { message: FlowInboundMessage; bytes: number }[];
  bytes: number;
}

interface Stream {
  session: Session;
  flowId: string;
  consumer: ReferenceFlowConsumer;
  pending: Set<string>;
}

type RecordTraffic = (envelope: object, verdict: EnvelopeVerdict) => void;
type Closed = Extract<FlowInboundMessage, { type: 'flow.closed' }>;
const reasons = new Set<FlowCloseReason>(['closed', 'invalid', 'overloaded', 'failed', 'revoked']);

function finish(stream: Stream, reason: FlowCloseReason, enqueue: boolean): Closed[] {
  const { session, flowId, pending, consumer } = stream;
  if (!reasons.has(reason) || !session.live.delete(flowId)) return [];
  pending.clear();
  session.queue = session.queue.filter(({ message, bytes }) => {
    if (message.flowId !== flowId || message.type === 'flow.opened') return true;
    session.bytes -= bytes;
    return false;
  });
  const message: Closed = { type: 'flow.closed', flowId, reason };
  if (enqueue) session.queue.push({ message, bytes: 0 });
  try {
    consumer.onClosed(reason);
  } catch (error) {
    // Cleanup and the processor's final notice still have to complete.
    globalThis.reportError?.(error);
  }
  return [message];
}

// Reserve room for a terminal delivery per live flow, even with no reader.
function room(session: Session, count = 1): boolean {
  return session.queue.length + session.live.size + count <= 1024;
}

function queue(stream: Stream, message: FlowInboundMessage, options?: FlowTransferOptions): boolean {
  const { session, flowId } = stream;
  if (!session.live.has(flowId)) return false;
  const list = options?.transfer;
  if (list !== undefined && !Array.isArray(list)) throw new TypeError('Expected a transfer list');
  const transfer = list && Array.from(list);
  let bytes = 0;
  if ('payload' in message) {
    const verdict = inspectFlowPayload(message.payload, transfer, size => { bytes = size; });
    if (verdict === 'invalid') throw new TypeError('Invalid flow payload or transfer');
    if (verdict === 'overloaded') throw new RangeError('Flow payload exceeds the local limit');
  }
  if (!session.live.has(flowId)) return false;
  if (!room(session) || session.bytes + bytes > 256 * 1024 * 1024) {
    finish(stream, 'overloaded', true);
    return false;
  }
  const copy = structuredClone(message, { transfer });
  session.queue.push({ message: copy, bytes });
  session.bytes += bytes;
  return true;
}

function controller(stream: Stream, descriptor: FlowDescriptor): ReferenceFlow {
  const { pending, session, flowId } = stream;
  let next = 0n;
  const handle: ReferenceFlow = {
    ...descriptor,
    get outstanding() { return pending.size; },
    pull(start, length, payload, options) {
      if (!session.live.has(flowId) || pending.size >= descriptor.capacity) return null;
      if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(length)
        || length <= 0 || !Number.isSafeInteger(start + length)) return null;
      const id = String(++next);
      pending.add(id);
      let accepted = false;
      try {
        accepted = queue(stream, { type: 'flow.pull', flowId, id, start, length, payload }, options);
        return accepted ? id : null;
      } finally {
        if (!accepted) pending.delete(id);
      }
    },
    cancel(pullId, reason = 'cancelled') {
      if ((reason !== 'cancelled' && reason !== 'expired') || !pending.delete(pullId)) return false;
      return queue(stream, { type: 'flow.cancel', flowId, pullId, reason });
    },
    signal(payload, options) {
      return queue(stream, { type: 'flow.signal', flowId, payload }, options);
    },
    close(reason = 'closed') {
      return finish(stream, reason, true).length === 1;
    },
  };
  return Object.freeze(handle);
}

function processMessage(stream: Stream, message: Record<string, unknown>, record: RecordTraffic): Closed[] {
  const { type, id } = message;
  const { pending, consumer, flowId } = stream;
  if (typeof type !== 'string' || !Object.hasOwn(ENVELOPE_SPECS, type)) return [];
  if (type === 'flow.pull.result' && typeof id === 'string' && id && !pending.has(id)) return [];
  const verdict = validateEnvelope(message);
  // Keep the transcript useful without retaining sample buffers or arbitrary
  // application data. In particular a late result never reaches validation.
  record(type === 'flow.pull.result' && typeof id === 'string' ? { type, flowId, id } : { type, flowId }, verdict);
  if (!verdict.ok) {
    const exhausted = verdict.errors.some(error => error.code === 'flow-payload-limit');
    return finish(stream, exhausted ? 'overloaded' : 'invalid', false);
  }
  if (type === 'flow.close') return finish(stream, 'closed', false);
  try {
    if (type === 'flow.signal') consumer.onSignal(message.payload as FlowValue);
    if (type === 'flow.pull.result' && typeof id === 'string' && pending.delete(id)) {
      consumer.onResult(typeof message.error === 'string'
        ? { id, error: message.error }
        : { id, payload: message.payload as FlowValue });
    }
  } catch {
    return finish(stream, 'failed', false);
  }
  return [];
}

/**
 * Supply the reference shell's local FLOW controls. The endpoint registry
 * binds authority, and only an explicit host call initiates work.
 * @param endpoints - Already authenticated endpoint registrations.
 * @param record - Receives metadata for live, recognized guest operations.
 * @returns Control and delivery hooks for this shell.
 * @example
 * const flows = createReferenceFlows(endpoints, record);
 */
export function createReferenceFlows(endpoints: EndpointRegistry, record: RecordTraffic) {
  const sessions = new Map<string, Session>();
  let next = 0n;
  function open(
    endpointId: string,
    descriptor: Omit<FlowDescriptor, 'flowId'>,
    consumer: ReferenceFlowConsumer,
  ): ReferenceFlow | null {
    if (!endpoints.hasDomain(endpointId, 'flow')) return null;
    const { format, ticksPerSecond, capacity } = descriptor;
    if (typeof format !== 'string' || !format || !Number.isSafeInteger(ticksPerSecond) || ticksPerSecond <= 0
      || !Number.isSafeInteger(capacity) || capacity <= 0 || capacity > 1024) return null;
    const session = sessions.get(endpointId) ?? { live: new Map<string, Stream>(), queue: [], bytes: 0 };
    if (session.live.size >= 256 || !room(session, 2)) return null;
    sessions.set(endpointId, session);
    const flowId = String(++next);
    const stream: Stream = { session, flowId, consumer, pending: new Set() };
    session.live.set(flowId, stream);
    const fields = { format, ticksPerSecond, capacity, flowId };
    queue(stream, { type: 'flow.opened', ...fields });
    return controller(stream, fields);
  }
  function handle(source: ReferenceEndpoint, message: Record<string, unknown>): Closed[] {
    const bound = endpoints.get(source.id)?.endpoint;
    if (!bound || bound.catalogId !== source.catalogId || bound.manifest?.id !== source.manifest?.id) return [];
    if (typeof message.flowId !== 'string') return [];
    const stream = sessions.get(source.id)?.live.get(message.flowId);
    return stream ? processMessage(stream, message, record) : [];
  }
  function take(endpointId: string): FlowInboundMessage[] {
    const session = sessions.get(endpointId);
    if (!session) return [];
    const messages = session.queue.map(packet => packet.message);
    session.queue = [];
    session.bytes = 0;
    if (!session.live.size) sessions.delete(endpointId);
    return messages;
  }
  function terminate(endpointId: string): void {
    const session = sessions.get(endpointId);
    if (!session) return;
    sessions.delete(endpointId);
    for (const stream of session.live.values()) finish(stream, 'revoked', false);
  }
  function reset(): void {
    // A close callback can open another registration. Reset the original set.
    const active = Array.from(sessions.keys());
    for (const id of active) terminate(id);
  }
  return { open, handle, take, terminate, reset };
}
