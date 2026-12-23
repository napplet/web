/** Clocked processor helpers, https://github.com/napplet/naps/pull/170. @module */
import type { FlowApi } from '@napplet/core';
import { flowOnOpened } from '@napplet/nap/flow/sdk';

export type {
  FlowApi, FlowCancellation, FlowCancelReason, FlowCloseReason, FlowDescriptor, FlowHandle,
  FlowPull, FlowResult, FlowTransferOptions, FlowValue,
} from '@napplet/core';
export { DOMAIN as FLOW_DOMAIN } from '@napplet/nap/flow/types';
export { flowOnOpened, flowOnOpened as onOpened };

/**
 * Delegate to the currently injected processor API.
 * @example
 * const off = flow.onOpened(handle => handle.onPull(pull => handle.reply(pull.id, null)));
 */
export const flow: FlowApi = { onOpened: flowOnOpened };
