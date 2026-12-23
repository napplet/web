/** Helpers for the current runtime's clocked processor. @module */
import type { FlowHandle, NappletGlobal } from '@napplet/core';

/**
 * Subscribe to flows authorized for this processor.
 * @param listener - Receives a handle. Install its listeners synchronously to observe cross-kind order.
 * @returns A function that stops observing openings.
 * @example
 * const stop = flowOnOpened(flow => flow.onPull(pull => flow.reply(pull.id, pull.payload)));
 */
export function flowOnOpened(listener: (flow: FlowHandle) => void): () => void {
  const flow = (window as Window & { napplet?: NappletGlobal }).napplet?.flow;
  if (!flow) throw new Error('window.napplet.flow is unavailable');
  return flow.onOpened(listener);
}
