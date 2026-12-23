import { inspectFlowPayload } from './payload.js';
import type {
  FlowBinding, FlowCancellation, FlowCloseReason, FlowDescriptor, FlowHandle, FlowOutboundMessage,
  FlowPost, FlowPull, FlowScheduler, FlowTransferOptions, FlowValue,
} from './types.js';

type Envelope = Record<string, unknown>;
type Listener<T> = (value: T) => void;
type Queue = { bytes: number };
type Events<T> = ReturnType<typeof events<T>>;
type Session = {
  post: FlowPost;
  parts: typeof components;
  queue: Queue;
  opened: Events<FlowHandle>;
  live: Map<string, Processor>;
  requestClose: (flowId: string) => void;
};
type Processor = {
  session: Session;
  capacity: number;
  pending: Set<string>;
  pulls: Events<FlowPull>;
  cancellations: Events<FlowCancellation>;
  signals: Events<FlowValue>;
  terminal?: FlowCloseReason;
  finish: (reason: FlowCloseReason, request: boolean) => boolean;
  charge: number;
  count: (bytes: number) => void;
};

/**
 * Bind one authorized NAP-FLOW guest to an existing private transport.
 * Expose only the API and dispose the binding when the registration ends.
 *
 * @param post - Synchronous handoff. Return false on refusal, throw on transport failure.
 * @param schedule - Captured task scheduler for deliveries directly from a port event.
 *   Omit only if the caller already dispatches outside the private event task.
 * @returns The guest API and the runtime's private delivery and teardown hooks.
 * @example
 * const binding = createFlow((message, transfer) => port.postMessage(message, [...transfer ?? []]), setTimeout);
 * const guestApi = binding.api;
 */
export function createFlow(post: FlowPost, schedule?: FlowScheduler): FlowBinding {
  return bindFlow(post, schedule, components);
}

/**
 * Render the same factory for a prelude that owns its own bootstrap. The
 * expression has no imports, free module identifiers or installation side effects.
 *
 * @returns A JavaScript expression evaluating to the createFlow factory.
 * @example
 * const source = flowBindingSource();
 */
export function flowBindingSource(): string {
  const members = Object.entries(components).map(([name, fn]) => name + ':(' + fn.toString() + ')');
  return '((post, schedule) => (' + bindFlow.toString() + ')(post, schedule, {' + members.join(',') + '}))';
}

// Explicit dependencies let the prelude run independently of bundler names.
const components = { inspect: inspectFlowPayload, events, open, deliver, send, defer, positive, text };

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function events<T>(queue: Queue) {
  type Item = { value: T; bytes: number };
  const pending: Item[] = [];
  const listeners = new Set<Listener<T>>();
  let ended = false;
  function notify(listener: Listener<T>, value: T): void {
    try {
      listener(value);
    } catch (error) {
      // One application listener cannot interrupt retirement or another listener.
      globalThis.reportError?.(error);
    }
  }
  function remove(index: number): T {
    const [item] = pending.splice(index, 1);
    queue.bytes -= item!.bytes;
    return item!.value;
  }
  function subscribe(listener: Listener<T>): () => void {
    if (!ended) {
      listeners.add(listener);
      while (pending.length && listeners.has(listener)) notify(listener, remove(0));
    }
    return () => { listeners.delete(listener); };
  }
  function emit(value: T, bytes: number): boolean {
    if (listeners.size === 0) {
      if (pending.length >= 1024 || queue.bytes + bytes > 256 * 1024 * 1024) return false;
      pending.push({ value, bytes });
      queue.bytes += bytes;
    } else if (listeners.size === 1) {
      for (const listener of listeners) {
        notify(listener, value);
        break;
      }
    } else {
      // Newly registered listeners start on the next delivery.
      const current = Array.from(listeners);
      for (const listener of current) if (listeners.has(listener)) notify(listener, value);
    }
    return true;
  }
  function forget(match: (value: T) => boolean): boolean {
    const index = pending.findIndex(item => match(item.value));
    if (index < 0) return false;
    remove(index);
    return true;
  }
  function end(): void {
    ended = true;
    for (const item of pending) queue.bytes -= item.bytes;
    pending.length = 0;
    listeners.clear();
  }
  return { subscribe, emit, forget, end, notify };
}

function send(flow: Processor, message: FlowOutboundMessage, options?: FlowTransferOptions): boolean {
  const { session, pending } = flow;
  if (flow.terminal) return false;
  const result = message.type === 'flow.pull.result';
  if (result && !pending.has(message.id)) return false;
  let transfer: ArrayBuffer[] | undefined;
  if ('payload' in message) {
    const list = options?.transfer;
    if (list !== undefined) {
      if (!Array.isArray(list) || list.length > 65_536) throw new TypeError('Invalid flow transfer list');
      transfer = [];
      for (let i = 0; i < list.length; i++) transfer.push(list[i]);
    }
    const verdict = session.parts.inspect(message.payload, transfer);
    if (verdict === 'invalid') throw new TypeError('Invalid flow payload or transfer');
    if (verdict === 'overloaded') throw new RangeError('Flow payload exceeds the local limit');
  }
  // Reading application-supplied options may have re-entered this binding.
  if (flow.terminal || (result && !pending.delete(message.id))) return false;
  try {
    if (session.post(message, transfer) !== false) return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'DataCloneError') {
      if (!flow.terminal && result) pending.add(message.id);
      throw error;
    }
    flow.finish('failed', true);
    return false;
  }
  if (!flow.terminal && result) pending.add(message.id);
  return false;
}

function open(session: Session, descriptor: FlowDescriptor): void {
  const { flowId, format, capacity, ticksPerSecond } = descriptor;
  const { opened, live, queue, parts } = session;
  const closed = parts.events<FlowCloseReason>(queue);
  const flow: Processor = {
    session, capacity, pending: new Set<string>(),
    pulls: parts.events<FlowPull>(queue),
    cancellations: parts.events<FlowCancellation>(queue),
    signals: parts.events<FlowValue>(queue),
    charge: 0,
    count(bytes) { flow.charge = bytes; },
    finish(reason, request) {
      if (flow.terminal) return false;
      flow.terminal = reason;
      live.delete(flowId);
      opened.forget(item => item === handle);
      flow.pending.clear();
      flow.pulls.end();
      flow.cancellations.end();
      flow.signals.end();
      if (request) session.requestClose(flowId);
      closed.emit(reason, 0);
      closed.end();
      return true;
    },
  };
  const handle: FlowHandle = Object.freeze({
    flowId, format, ticksPerSecond, capacity,
    onPull: flow.pulls.subscribe,
    onCancel: flow.cancellations.subscribe,
    onSignal: flow.signals.subscribe,
    onClosed(listener: Listener<FlowCloseReason>) {
      if (!flow.terminal) return closed.subscribe(listener);
      closed.notify(listener, flow.terminal);
      return () => undefined;
    },
    reply: (id: string, payload: FlowValue, options?: FlowTransferOptions) =>
      parts.send(flow, { type: 'flow.pull.result', flowId, id, payload }, options),
    fail: (id: string, error: string) =>
      parts.text(error) && parts.send(flow, { type: 'flow.pull.result', flowId, id, error }),
    signal: (payload: FlowValue, options?: FlowTransferOptions) =>
      parts.send(flow, { type: 'flow.signal', flowId, payload }, options),
    close: () => flow.finish('closed', true),
  });
  live.set(flowId, flow);
  if (!opened.emit(handle, 0)) flow.finish('overloaded', true);
}

function deliver(flow: Processor, message: Envelope): void {
  const { pending, capacity, pulls, cancellations, signals, count, finish } = flow;
  const { text, positive, inspect } = flow.session.parts;
  switch (message.type) {
    case 'flow.pull': {
      const { id, start, length, payload } = message;
      if (!text(id) || pending.has(id) || typeof start !== 'number' || !Number.isSafeInteger(start)
        || start < 0 || !positive(length) || !Number.isSafeInteger(start + length) || pending.size >= capacity) {
        finish('invalid', true);
        return;
      }
      const verdict = inspect(payload, undefined, count);
      if (verdict !== 'ok') {
        finish(verdict, true);
        return;
      }
      pending.add(id);
      if (!pulls.emit({ id, start, length, payload: payload as FlowValue }, flow.charge)) finish('overloaded', true);
      return;
    }
    case 'flow.cancel': {
      const { pullId, reason } = message;
      if (!text(pullId) || (reason !== 'cancelled' && reason !== 'expired')) {
        finish('invalid', true);
      } else if (pending.delete(pullId) && !pulls.forget(item => item.id === pullId)) {
        if (!cancellations.emit({ pullId, reason }, 0)) finish('overloaded', true);
      }
      return;
    }
    case 'flow.signal': {
      const verdict = inspect(message.payload, undefined, count);
      if (verdict !== 'ok') finish(verdict, true);
      else if (!signals.emit(message.payload as FlowValue, flow.charge)) finish('overloaded', true);
      return;
    }
    case 'flow.closed': {
      const { reason } = message;
      if (reason === 'closed' || reason === 'revoked' || reason === 'invalid'
        || reason === 'overloaded' || reason === 'failed') finish(reason, false);
      else finish('invalid', true);
      return;
    }
    case 'flow.opened':
    case 'flow.pull.result':
    case 'flow.close':
      finish('invalid', true);
  }
}

// The private port event may be visible through window.event for the entire
// task, including microtasks. During that task touch only captured intrinsics,
// own linked-list fields and the trusted scheduler. The shell bounds bytes
// before posting. Payload inspection and guest callbacks run in the next task.
function defer(
  schedule: FlowScheduler,
  consume: (message: unknown) => void,
  overload: (id: string, reason?: FlowCloseReason, request?: boolean) => void,
  known: (flowId: string) => boolean,
) {
  type Packet = { message: unknown; next: Packet | undefined };
  let head: Packet | undefined;
  let tail: Packet | undefined;
  let count = 0;
  let closed = 0;
  let excess = 0;
  const create = Object.create;
  let terminals: Record<string, FlowCloseReason> = create(null);
  let requests: Record<string, true> = create(null);
  let overflow: Record<string, true> = create(null);
  const own = Object.getOwnPropertyDescriptor;

  function closeReason(message: object): FlowCloseReason | undefined {
    const reason = own(message, 'reason')?.value;
    return reason === 'closed' || reason === 'revoked' || reason === 'invalid'
      || reason === 'overloaded' || reason === 'failed' ? reason : undefined;
  }

  function queuedOpening(flowId: string): boolean {
    let item = head;
    while (item) {
      const { message } = item;
      if (message && typeof message === 'object'
        && own(message, 'flowId')?.value === flowId
        && own(message, 'type')?.value === 'flow.opened') return true;
      item = item.next;
    }
    return false;
  }

  function queuedTerminals(): Record<string, FlowCloseReason> {
    const retained: Record<string, FlowCloseReason> = create(null);
    let item = head;
    while (item) {
      const { message } = item;
      if (message && typeof message === 'object'
        && typeof own(message, 'flowId')?.value === 'string'
        && own(message, 'type')?.value === 'flow.closed') {
        const reason = closeReason(message);
        const flowId = own(message, 'flowId')!.value as string;
        if (reason && retained[flowId] === undefined) retained[flowId] = reason;
      }
      item = item.next;
    }
    for (const flowId of Object.keys(terminals)) {
      if (retained[flowId] === undefined && !requests[flowId]) retained[flowId] = terminals[flowId]!;
    }
    return retained;
  }

  function drain(): void {
    const terminal = terminals;
    const requested = requests;
    const rejected = overflow;
    let item = head;
    reset();
    while (item) {
      const { message } = item;
      if (message && typeof message === 'object') {
        const { flowId, type } = message as Envelope;
        if (typeof flowId !== 'string' || terminal[flowId] === undefined || type === 'flow.opened') consume(message);
      }
      item = item.next;
    }
    for (const id of Object.keys(terminal)) overload(id, terminal[id]!, requested[id] === true);
    for (const id of Object.keys(rejected)) overload(id);
  }
  function reset(): void {
    head = tail = undefined;
    count = closed = excess = 0;
    terminals = create(null);
    requests = create(null);
    overflow = create(null);
  }
  function receive(message: unknown): void {
    if (!message || typeof message !== 'object') return;
    const type = own(message, 'type')?.value;
    if (type !== 'flow.opened' && type !== 'flow.pull' && type !== 'flow.cancel' && type !== 'flow.signal'
      && type !== 'flow.closed' && type !== 'flow.close' && type !== 'flow.pull.result') return;
    if (count >= 1024) {
      const id = own(message, 'flowId')?.value;
      if (typeof id !== 'string' || id.length === 0) return;
      const reason = type === 'flow.closed' ? closeReason(message) : undefined;
      if (terminals[id] !== undefined) {
        if (reason && requests[id]) {
          terminals[id] = reason;
          delete requests[id];
        }
      } else if (overflow[id] !== undefined) {
        if (reason) {
          delete overflow[id];
          excess--;
        }
      } else if (closed < 256 && (known(id) || queuedOpening(id))) {
        terminals[id] = reason ?? 'overloaded';
        if (!reason) requests[id] = true;
        closed++;
      } else if (type === 'flow.opened' && excess < 256) {
        overflow[id] = true;
        excess++;
      }
      return;
    }
    const item: Packet = { message, next: undefined };
    if (tail) tail.next = item;
    else head = item;
    tail = item;
    if (++count === 1) schedule(drain);
  }
  return { receive, reset, queuedTerminals };
}

function bindFlow(post: FlowPost, schedule: FlowScheduler | undefined, parts: typeof components): FlowBinding {
  const queue = { bytes: 0 };
  const opened = parts.events<FlowHandle>(queue);
  const live = new Map<string, Processor>();
  const known = Map.prototype.has.bind(live);
  let disposed = false;

  function requestClose(flowId: string): void {
    try {
      post({ type: 'flow.close', flowId });
    } catch {
      // The local endpoint has retired the flow. A failed transport cannot
      // carry another close request.
    }
  }

  const session: Session = { post, parts, queue, opened, live, requestClose };
  function consume(message: unknown): void {
    if (disposed || !message || typeof message !== 'object' || Array.isArray(message)) return;
    const envelope = message as Envelope;
    const { flowId, format, capacity, ticksPerSecond } = envelope;
    if (!parts.text(flowId)) return;
    const flow = live.get(flowId);
    if (flow) return parts.deliver(flow, envelope);
    if (envelope.type !== 'flow.opened') return;
    if (!parts.text(format) || !parts.positive(capacity) || !parts.positive(ticksPerSecond)
      || live.size >= 256 || capacity > 1024) {
      requestClose(flowId);
      return;
    }
    parts.open(session, { flowId, format, capacity, ticksPerSecond });
  }
  function overload(id: string, reason?: FlowCloseReason, request = reason === undefined): void {
    if (disposed) return;
    const flow = live.get(id);
    if (flow) flow.finish(reason ?? 'overloaded', request);
    else if (request) requestClose(id);
  }
  const tasks = schedule && parts.defer(schedule, consume, overload, known);
  function receive(message: unknown): void {
    if (disposed) return;
    if (tasks) tasks.receive(message);
    else consume(message);
  }
  function dispose(reason: 'failed' | 'revoked' = 'revoked'): void {
    if (disposed) return;
    disposed = true;
    const endings = tasks?.queuedTerminals();
    tasks?.reset();
    opened.end();
    for (const [flowId, flow] of live) flow.finish(endings?.[flowId] ?? reason, false);
  }
  return { api: Object.freeze({ onOpened: opened.subscribe }), receive, dispose };
}
