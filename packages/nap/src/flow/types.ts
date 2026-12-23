/** NAP-FLOW processor records and envelopes, https://github.com/napplet/naps/pull/170. */
import type { FlowNapMessage } from '@napplet/core';

export type {
  FlowApi, FlowBinding, FlowCancellation, FlowCancelReason, FlowCloseReason, FlowDescriptor,
  FlowHandle, FlowInboundMessage, FlowNapMessage, FlowOutboundMessage, FlowPost, FlowPull,
  FlowResult, FlowScheduler, FlowTransferOptions, FlowValue,
} from '@napplet/core';

/** Domain of a shell-driven clocked processor. */
export const DOMAIN = 'flow' as const;

/** Individual carriers narrowed from the binding's shared discriminated union. */
export type FlowOpenedMessage = Extract<FlowNapMessage, {
  type: 'flow.opened';
}>;
export type FlowPullMessage = Extract<FlowNapMessage, {
  type: 'flow.pull';
}>;
export type FlowPullResultMessage = Extract<FlowNapMessage, {
  type: 'flow.pull.result';
}>;
export type FlowCancelMessage = Extract<FlowNapMessage, {
  type: 'flow.cancel';
}>;
export type FlowSignalMessage = Extract<FlowNapMessage, {
  type: 'flow.signal';
}>;
export type FlowCloseMessage = Extract<FlowNapMessage, {
  type: 'flow.close';
}>;
export type FlowClosedMessage = Extract<FlowNapMessage, {
  type: 'flow.closed';
}>;
