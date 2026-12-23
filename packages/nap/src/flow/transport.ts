import { createFlow, type FlowApi, type FlowBinding, type FlowScheduler } from '@napplet/core';
import type { ShellMessage } from '../boundary.js';

function captureScheduler(): FlowScheduler {
  const host = globalThis as typeof globalThis & {
    scheduler?: { postTask(task: () => void): Promise<void> };
  };
  const submit = host.scheduler?.postTask?.bind(host.scheduler);
  const timer = globalThis.setTimeout.bind(globalThis);
  if (submit) {
    return task => {
      let submitting = true;
      void submit(() => {
        if (submitting) timer(task, 0);
        else task();
      });
      submitting = false;
    };
  }
  return task => { timer(task, 0); };
}

/**
 * Route clocked work on the existing NIP-5D port. Capture event access and
 * sending before guest code starts. Only the processor API leaves this scope.
 * @param port - A private, authenticated napplet endpoint.
 * @param dispatch - Existing listener for all other domains.
 * @returns An installer that also handles revocation.
 * @example
 * const configure = bindFlowTransport(port, dispatch);
 * const api = configure(true);
 */
export function bindFlowTransport(
  port: MessagePort,
  dispatch: (message: ShellMessage) => void,
): (enabled: boolean) => FlowApi | undefined {
  const schedule = captureScheduler();
  let scheduledTerminal = false;
  let lost: 'failed' | 'revoked' | undefined;
  const scheduleDelivery: FlowScheduler = task => {
    schedule(() => {
      const retainTerminal = scheduledTerminal;
      scheduledTerminal = false;
      if (!lost || retainTerminal) task();
    });
  };
  const post = port.postMessage.bind(port);
  const own = Object.getOwnPropertyDescriptor;
  const getter = typeof MessageEvent !== 'undefined' && own(MessageEvent.prototype, 'data')?.get;
  const read = getter && Function.prototype.call.bind(getter);
  const startsWith = Function.prototype.call.bind(String.prototype.startsWith);
  const listen = typeof port.addEventListener === 'function' ? port.addEventListener.bind(port) : undefined;
  let binding: FlowBinding | undefined;

  function retire(reason: 'failed' | 'revoked'): void {
    if (lost) return;
    lost = reason;
    const previous = binding;
    if (!previous) return;
    schedule(() => {
      if (binding !== previous) return;
      binding = undefined;
      previous.dispose(reason);
    });
  }

  port.onmessage = event => {
    const field = own(event, 'data');
    const message = field ? field.value : read && read(event);
    if (!message || typeof message !== 'object') return;
    const type = own(message, 'type')?.value;
    if (typeof type !== 'string') return;
    if (startsWith(type, 'flow.')) {
      if (!lost) {
        if (type === 'flow.closed') scheduledTerminal = true;
        binding?.receive(message);
      }
    }
    else dispatch(message);
  };
  port.onmessageerror = () => { retire('failed'); };
  listen?.('close', () => { retire('revoked'); });

  return enabled => {
    if (!enabled) {
      if (lost) return undefined;
      const previous = binding;
      binding = undefined;
      previous?.dispose();
      return undefined;
    }
    if (lost) return undefined;
    // A native post is the single snapshot or ownership move. A retry through
    // generic proxy normalization would change the value or move it twice.
    binding ??= createFlow((message, transfer) => {
      if (lost) return false;
      // The binding has already snapshotted and validated the transfer list.
      if (transfer?.length) post(message, transfer as ArrayBuffer[]);
      else post(message);
    }, scheduleDelivery);
    return binding.api;
  };
}
