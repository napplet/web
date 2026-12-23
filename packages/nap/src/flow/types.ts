/** NAP-FLOW processor records and envelopes, https://github.com/napplet/naps/pull/170. */
export type {
  FlowApi, FlowBinding, FlowCancellation, FlowCancelReason, FlowCloseReason, FlowDescriptor,
  FlowHandle, FlowInboundMessage, FlowNapMessage, FlowOutboundMessage, FlowPost, FlowPull,
  FlowResult, FlowScheduler, FlowTransferOptions, FlowValue,
} from '@napplet/core';

/** Domain of a shell-driven clocked processor. */
export const DOMAIN = 'flow' as const;
