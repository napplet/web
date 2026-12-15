/**
 * Napplet NAP rendezvous types entrypoint.
 *
 * Wire envelopes for the NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a,
 * §Wire Protocol). The proposal is not on the NAP track yet; this surface is
 * provisional and the living proposal text governs.
 *
 * @module
 */

import type {
  NappletMessage,
  RendezvousBytes,
  RendezvousEvent,
  RendezvousFailureReason,
  RendezvousFeature,
  RendezvousHostRequest,
  RendezvousInviteRequest,
  RendezvousJoinRequest,
  RendezvousListing,
  RendezvousListingPatch,
  RendezvousListQuery,
  RendezvousSessionInfo,
  RendezvousTransportClass,
} from '@napplet/core';

/** The NAP domain name for rendezvous messages. */
export const DOMAIN = 'rendezvous' as const;

/**
 * Every `FailureReason` the proposal defines, in specification order.
 *
 * @example
 * ```ts
 * RENDEZVOUS_FAILURE_REASONS.includes('privacy unsupported'); // true
 * ```
 */
export const RENDEZVOUS_FAILURE_REASONS: readonly RendezvousFailureReason[] = [
  'no peers',
  'ice failed',
  'signaling unavailable',
  'policy denied',
  'privacy unsupported',
  'identity unavailable',
  'rejected',
  'timeout',
  'full',
  'unsupported',
  'queue full',
  'invalid request',
] as const;

export type {
  RendezvousFeature,
  RendezvousScope,
  RendezvousAccessKind,
  RendezvousNetworkGate,
  RendezvousIdentityMode,
  RendezvousPrivacyPosture,
  RendezvousAdmissionMode,
  RendezvousSessionState,
  RendezvousListingStatus,
  RendezvousPeerState,
  RendezvousTransportClass,
  RendezvousFailureReason,
  RendezvousBytes,
  RendezvousInfo,
  RendezvousAccessPolicy,
  RendezvousDeliveryOptions,
  RendezvousSignalingHints,
  RendezvousActiveSignaling,
  RendezvousHostRequest,
  RendezvousListingPatch,
  RendezvousListQuery,
  RendezvousListing,
  RendezvousListingPage,
  RendezvousJoinRequest,
  RendezvousSessionInfo,
  RendezvousSessionResult,
  RendezvousHostResult,
  RendezvousJoinResult,
  RendezvousInviteRequest,
  RendezvousInviteResult,
  RendezvousAdmitResult,
  RendezvousPeerInfo,
  RendezvousStateEvent,
  RendezvousRequestEvent,
  RendezvousPeerEvent,
  RendezvousMessageEvent,
  RendezvousBytesEvent,
  RendezvousStatsEvent,
  RendezvousInviteEvent,
  RendezvousClosedEvent,
  RendezvousEvent,
  RendezvousFailure,
  RendezvousApi,
} from '@napplet/core';

/** Base interface for all rendezvous NAP messages. */
export interface RendezvousMessage extends NappletMessage {
  type: `rendezvous.${string}`;
}

/** Error fields shared by every `rendezvous.*.result`. Mutually exclusive with success fields. */
export interface RendezvousErrorFields {
  error?: string;
  reason?: RendezvousFailureReason;
}

/** Request runtime capabilities. */
export interface RendezvousInfoMessage extends RendezvousMessage {
  type: 'rendezvous.info';
  id: string;
}

/** Result of `rendezvous.info`. */
export interface RendezvousInfoResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.info.result';
  id: string;
  features?: RendezvousFeature[];
  maxPayloadBytes?: number;
  maxRoomLength?: number;
  transports?: RendezvousTransportClass[];
}

/** Host a live session. */
export interface RendezvousHostMessage extends RendezvousMessage {
  type: 'rendezvous.host';
  id: string;
  request: RendezvousHostRequest;
}

/** Result of `rendezvous.host`. */
export interface RendezvousHostResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.host.result';
  id: string;
  session?: RendezvousSessionInfo;
}

/** Update a hosted session's listing. */
export interface RendezvousUpdateMessage extends RendezvousMessage {
  type: 'rendezvous.update';
  id: string;
  sessionId: string;
  patch: RendezvousListingPatch;
}

/** Result of `rendezvous.update`. */
export interface RendezvousUpdateResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.update.result';
  id: string;
  session?: RendezvousSessionInfo;
}

/** Discover live sessions. */
export interface RendezvousListMessage extends RendezvousMessage {
  type: 'rendezvous.list';
  id: string;
  query: RendezvousListQuery;
}

/** Result of `rendezvous.list`. */
export interface RendezvousListResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.list.result';
  id: string;
  listings?: RendezvousListing[];
  complete?: boolean;
}

/** Join a session by listing, invite, or room. */
export interface RendezvousJoinMessage extends RendezvousMessage {
  type: 'rendezvous.join';
  id: string;
  request: RendezvousJoinRequest;
}

/** Result of `rendezvous.join`. */
export interface RendezvousJoinResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.join.result';
  id: string;
  session?: RendezvousSessionInfo;
}

/** Invite recipients to a hosted session. */
export interface RendezvousInviteMessage extends RendezvousMessage {
  type: 'rendezvous.invite';
  id: string;
  sessionId: string;
  request?: RendezvousInviteRequest;
}

/** Result of `rendezvous.invite`. */
export interface RendezvousInviteResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.invite.result';
  id: string;
  status?: 'sent' | 'cancelled';
  count?: number;
}

/** Decide a pending admission request. */
export interface RendezvousAdmitMessage extends RendezvousMessage {
  type: 'rendezvous.admit';
  id: string;
  sessionId: string;
  requestId: string;
  accept: boolean;
}

/** Result of `rendezvous.admit`. */
export interface RendezvousAdmitResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.admit.result';
  id: string;
  status?: 'accepted' | 'rejected' | 'expired';
}

/** Send an application payload; broadcast when `to` is omitted. */
export interface RendezvousSendMessage extends RendezvousMessage {
  type: 'rendezvous.send';
  id: string;
  sessionId: string;
  payload: unknown;
  to?: string;
}

/** Result of `rendezvous.send`. */
export interface RendezvousSendResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.send.result';
  id: string;
}

/**
 * Send one byte sequence as canonical padded base64.
 *
 * @example
 * ```ts
 * const msg: RendezvousSendBytesMessage = {
 *   type: 'rendezvous.sendBytes', id: 'r2', sessionId: 'sess_01', bytes: 'AAEC/w==',
 * };
 * ```
 */
export interface RendezvousSendBytesMessage extends RendezvousMessage {
  type: 'rendezvous.sendBytes';
  id: string;
  sessionId: string;
  bytes: RendezvousBytes;
  to?: string;
}

/** Result of `rendezvous.sendBytes`. */
export interface RendezvousSendBytesResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.sendBytes.result';
  id: string;
}

/** Close a session. */
export interface RendezvousCloseMessage extends RendezvousMessage {
  type: 'rendezvous.close';
  id: string;
  sessionId: string;
  reason?: string;
}

/** Result of `rendezvous.close`. */
export interface RendezvousCloseResultMessage extends RendezvousMessage, RendezvousErrorFields {
  type: 'rendezvous.close.result';
  id: string;
}

/** Runtime-pushed rendezvous event. */
export interface RendezvousEventMessage extends RendezvousMessage {
  type: 'rendezvous.event';
  event: RendezvousEvent;
}

/** Napplet -> runtime rendezvous messages. */
export type RendezvousOutboundMessage =
  | RendezvousInfoMessage
  | RendezvousHostMessage
  | RendezvousUpdateMessage
  | RendezvousListMessage
  | RendezvousJoinMessage
  | RendezvousInviteMessage
  | RendezvousAdmitMessage
  | RendezvousSendMessage
  | RendezvousSendBytesMessage
  | RendezvousCloseMessage;

/** Runtime -> napplet rendezvous messages. */
export type RendezvousInboundMessage =
  | RendezvousInfoResultMessage
  | RendezvousHostResultMessage
  | RendezvousUpdateResultMessage
  | RendezvousListResultMessage
  | RendezvousJoinResultMessage
  | RendezvousInviteResultMessage
  | RendezvousAdmitResultMessage
  | RendezvousSendResultMessage
  | RendezvousSendBytesResultMessage
  | RendezvousCloseResultMessage
  | RendezvousEventMessage;

/** All rendezvous NAP messages. */
export type RendezvousNapMessage = RendezvousOutboundMessage | RendezvousInboundMessage;
