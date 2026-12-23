/**
 * Web binding of the reviewed experimental NAP-FLOW text.
 * Web payloads follow https://github.com/napplet/naps/pull/166.
 * The selected format determines the meaning of each opaque payload.
 */
export type FlowValue =
  | null | boolean | string | number
  | ArrayBuffer
  | (ArrayBufferView & { readonly BYTES_PER_ELEMENT: number; readonly length: number })
  | readonly FlowValue[]
  | { readonly [key: string]: FlowValue };

export type FlowCancelReason = 'cancelled' | 'expired';
export type FlowCloseReason = 'closed' | 'revoked' | 'overloaded' | 'invalid' | 'failed';

export interface FlowDescriptor {
  readonly flowId: string;
  readonly format: string;
  readonly ticksPerSecond: number;
  readonly capacity: number;
}

export interface FlowPull {
  readonly id: string;
  readonly start: number;
  readonly length: number;
  readonly payload: FlowValue;
}

export interface FlowCancellation {
  readonly pullId: string;
  readonly reason: FlowCancelReason;
}

export type FlowResult = { id: string } & (
  | { payload: FlowValue; error?: never }
  | { error: string; payload?: never }
);

type Signal = { type: 'flow.signal'; flowId: string; payload: FlowValue };

export type FlowInboundMessage =
  | ({ type: 'flow.opened' } & FlowDescriptor)
  | ({ type: 'flow.pull'; flowId: string } & FlowPull)
  | ({ type: 'flow.cancel'; flowId: string } & FlowCancellation)
  | Signal
  | { type: 'flow.closed'; flowId: string; reason: FlowCloseReason };

export type FlowOutboundMessage =
  | ({ type: 'flow.pull.result'; flowId: string } & FlowResult)
  | Signal
  | { type: 'flow.close'; flowId: string };

export type FlowNapMessage = FlowInboundMessage | FlowOutboundMessage;

/** Optionally relinquish listed backing stores to the sole recipient on success. */
export interface FlowTransferOptions {
  readonly transfer?: readonly ArrayBuffer[];
}

type Subscribe<T> = (listener: (value: T) => void) => () => void;

/**
 * Return values report local acceptance only. There is no delivery receipt.
 * Excluded payload values and malformed transfer lists throw before handoff.
 */
export interface FlowHandle extends FlowDescriptor {
  onPull: Subscribe<FlowPull>;
  onCancel: Subscribe<FlowCancellation>;
  onSignal: Subscribe<FlowValue>;
  onClosed: Subscribe<FlowCloseReason>;
  reply(id: string, payload: FlowValue, options?: FlowTransferOptions): boolean;
  fail(id: string, error: string): boolean;
  signal(payload: FlowValue, options?: FlowTransferOptions): boolean;
  close(): boolean;
}

/** Expose only this object in the guest namespace. */
export interface FlowApi {
  onOpened: Subscribe<FlowHandle>;
}

/** Synchronously hand off an envelope on the authenticated transport. */
export type FlowPost = (message: FlowOutboundMessage, transfer?: readonly ArrayBuffer[]) => void | boolean;

export interface FlowBinding {
  readonly api: FlowApi;
  /** Feed only authenticated deliveries from this registration. */
  receive(message: unknown): void;
  /** End every live handle locally and release listeners. */
  dispose(reason?: 'failed' | 'revoked'): void;
}

/** Queue a task that runs after the private carrier's event has unwound. */
export type FlowScheduler = (drain: () => void) => void;
