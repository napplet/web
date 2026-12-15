/**
 * NAP-RENDEZVOUS types: cross-shell live sessions and rendezvous.
 *
 * Shapes follow the NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a, §API Surface,
 * §Schemas). That proposal is not on the NAP track yet; this binding is provisional
 * and the living proposal text governs every field.
 *
 * @module
 */
import type { Subscription } from './nostr.js';

/** Optional runtime behavior advertised by `info().features`. */
export type RendezvousFeature =
  | 'discover'
  | 'advertise'
  | 'invite'
  | 'admission'
  | 'account-identity'
  | 'relayed-privacy'
  | 'bytes'
  | 'unreliable'
  | 'local-mesh';

/** Where a session is discovered or bridged. */
export type RendezvousScope = 'all' | 'internet' | 'local';

/** Discoverability and entry gate of a session. */
export type RendezvousAccessKind = 'unlisted' | 'open' | 'passphrase' | 'network' | 'invite';

/** Social-graph gate used when `access.kind` is `"network"`. */
export type RendezvousNetworkGate = 'follows' | 'follows-of-follows' | 'list';

/** Identity posture of the local endpoint or a peer. */
export type RendezvousIdentityMode = 'ephemeral' | 'account';

/** Network privacy posture; `"relayed"` withholds host and server-reflexive addresses. */
export type RendezvousPrivacyPosture = 'direct' | 'relayed';

/** Whether remote peers are admitted automatically or by the hosting napplet. */
export type RendezvousAdmissionMode = 'auto' | 'host';

/** Session lifecycle state. */
export type RendezvousSessionState = 'connecting' | 'open' | 'closed';

/** Advertised listing status. */
export type RendezvousListingStatus = 'open' | 'full' | 'closed';

/** Peer membership state. */
export type RendezvousPeerState = 'joined' | 'left' | 'failed';

/** Coarse transport path class. Never a raw address. */
export type RendezvousTransportClass = 'local' | 'mesh' | 'direct' | 'relayed';

/** Machine-readable failure reason carried in `reason` on error results and some events. */
export type RendezvousFailureReason =
  | 'no peers'
  | 'ice failed'
  | 'signaling unavailable'
  | 'policy denied'
  | 'privacy unsupported'
  | 'identity unavailable'
  | 'rejected'
  | 'timeout'
  | 'full'
  | 'unsupported'
  | 'queue full'
  | 'invalid request';

/**
 * Opaque bytes on the JSON wire: canonical padded RFC 4648 base64 text (standard
 * alphabet, required `=` padding, zero pad bits, no whitespace, no data-URL prefix).
 * Empty bytes encode as `""`.
 */
export type RendezvousBytes = string;

/** Runtime capabilities returned by `info()`. */
export interface RendezvousInfo {
  features: RendezvousFeature[];
  /** Largest payload for `send` (UTF-8 JSON) and `sendBytes` (decoded bytes). At least 16384. */
  maxPayloadBytes: number;
  /** Largest accepted room identifier length. At least 64. */
  maxRoomLength: number;
  /** Informational transport classes available to this shell. */
  transports: RendezvousTransportClass[];
}

/** Discoverability and entry gate requested on `host`. */
export interface RendezvousAccessPolicy {
  kind: RendezvousAccessKind;
  /** Caller-supplied room identifier. The runtime mints one when omitted on `host`. */
  room?: string;
  /** Required for `"passphrase"`. Consumed locally by the runtime and never transmitted. */
  passphrase?: string;
  /** Required for `"network"`. */
  network?: RendezvousNetworkGate;
  /** Required when `network` is `"list"`: NIP-51 coordinate `"<kind>:<pubkey>:<d>"`. */
  listAddress?: string;
}

/** Whole-session delivery semantics. */
export interface RendezvousDeliveryOptions {
  /** Omitted means `true`. */
  ordered?: boolean;
  /** Omitted means reliable delivery; `0` means never retransmit. */
  maxRetransmits?: number;
}

/** Advisory signaling relay hints; subject to shell policy. */
export interface RendezvousSignalingHints {
  /** Up to 8 `wss://` URLs. */
  relays?: string[];
}

/** Signaling relays the runtime actually uses for a session. */
export interface RendezvousActiveSignaling {
  relays: string[];
}

/** Request to host a live session. Only `protocol` is required. */
export interface RendezvousHostRequest {
  /** Application protocol label, e.g. `"whiteboard/1"`. */
  protocol: string;
  protocolAddress?: string;
  channel?: string;
  scope?: RendezvousScope;
  access?: RendezvousAccessPolicy;
  identity?: RendezvousIdentityMode;
  privacy?: RendezvousPrivacyPosture;
  admission?: RendezvousAdmissionMode;
  delivery?: RendezvousDeliveryOptions;
  signaling?: RendezvousSignalingHints;
  title?: string;
  summary?: string;
  /** Maximum participants including the host, `2..64`. */
  capacity?: number;
}

/** Listing fields a host may change with `update`. */
export interface RendezvousListingPatch {
  title?: string;
  summary?: string;
  status?: RendezvousListingStatus;
  capacity?: number;
}

/** Discovery query for `list`. */
export interface RendezvousListQuery {
  protocol: string;
  protocolAddress?: string;
  scope?: RendezvousScope;
  /** `1..50`; omitted means 20. */
  limit?: number;
}

/** A discovered live session. `title` and `summary` are untrusted remote text. */
export interface RendezvousListing {
  id: string;
  protocol: string;
  protocolAddress?: string;
  scope: 'internet' | 'local';
  access: RendezvousAccessKind;
  identityRequired: RendezvousIdentityMode;
  title?: string;
  summary?: string;
  hostPubkey?: string;
  capacity?: number;
  participants?: number;
  status: RendezvousListingStatus;
  expiresAt?: number;
}

/** Result of `list`. */
export interface RendezvousListingPage {
  listings: RendezvousListing[];
  /** `false` when one or more discovery sources failed or timed out. */
  complete: boolean;
}

/**
 * Request to join a session. Supply exactly one target: `listingId`, `inviteId`,
 * or `room` (with `protocol`).
 */
export interface RendezvousJoinRequest {
  listingId?: string;
  inviteId?: string;
  protocol?: string;
  room?: string;
  channel?: string;
  passphrase?: string;
  identity?: RendezvousIdentityMode;
  privacy?: RendezvousPrivacyPosture;
  delivery?: RendezvousDeliveryOptions;
  signaling?: RendezvousSignalingHints;
}

/** Snapshot of a session owned by this napplet endpoint. */
export interface RendezvousSessionInfo {
  id: string;
  role: 'host' | 'guest';
  protocol: string;
  channel: string;
  state: RendezvousSessionState;
  room?: string;
  identity: RendezvousIdentityMode;
  selfPeerId: string;
  privacy: RendezvousPrivacyPosture;
  admission: RendezvousAdmissionMode;
  delivery: RendezvousDeliveryOptions;
  maxPayloadBytes: number;
  signaling: RendezvousActiveSignaling;
  listingId?: string;
}

/** Result of `host`, `join`, and `update`. */
export interface RendezvousSessionResult {
  session: RendezvousSessionInfo;
}

/** Result of `host`. */
export type RendezvousHostResult = RendezvousSessionResult;

/** Result of `join`. */
export type RendezvousJoinResult = RendezvousSessionResult;

/** Options for `invite`. */
export interface RendezvousInviteRequest {
  /** `1..16` 64-hex pubkeys. Omitted lets the shell offer a recipient picker. */
  pubkeys?: string[];
  includePassphrase?: boolean;
  /** `60..86400`. */
  expiresInSeconds?: number;
}

/** Result of `invite`. `"sent"` means delivery was accepted, not that anyone joined. */
export interface RendezvousInviteResult {
  status: 'sent' | 'cancelled';
  count?: number;
}

/** Terminal admission decision for one request. */
export interface RendezvousAdmitResult {
  status: 'accepted' | 'rejected' | 'expired';
}

/** Shell-attested peer description. Never carries raw addresses, SDP, or ICE candidates. */
export interface RendezvousPeerInfo {
  id: string;
  identity: RendezvousIdentityMode;
  /** Represents the peer's Nostr account only when `identity` is `"account"`. */
  pubkey?: string;
  transport?: RendezvousTransportClass;
}

/** Session state change. */
export interface RendezvousStateEvent {
  type: 'state';
  sessionId: string;
  state: RendezvousSessionState;
}

/** Pre-connection admission request (host sessions with `admission: "host"`). */
export interface RendezvousRequestEvent {
  type: 'request';
  sessionId: string;
  requestId: string;
  peer: RendezvousPeerInfo;
  expiresAt?: number;
}

/** Peer membership change. */
export interface RendezvousPeerEvent {
  type: 'peer';
  sessionId: string;
  peer: RendezvousPeerInfo;
  state: RendezvousPeerState;
  reason?: RendezvousFailureReason;
}

/** Untrusted application payload from a peer. */
export interface RendezvousMessageEvent {
  type: 'message';
  sessionId: string;
  /** Sending `peer.id`. */
  from: string;
  payload: unknown;
}

/** Untrusted byte payload from a peer. */
export interface RendezvousBytesEvent {
  type: 'bytes';
  sessionId: string;
  from: string;
  bytes: RendezvousBytes;
}

/** Advisory per-peer stats. */
export interface RendezvousStatsEvent {
  type: 'stats';
  sessionId: string;
  peerId: string;
  rttMs?: number;
  transport?: RendezvousTransportClass;
}

/** Inbound invitation; join it with `join({ inviteId })`. */
export interface RendezvousInviteEvent {
  type: 'invite';
  inviteId: string;
  protocol: string;
  hostPubkey: string;
  title?: string;
  expiresAt?: number;
}

/** Terminal session close. No further events follow for `sessionId`. */
export interface RendezvousClosedEvent {
  type: 'closed';
  sessionId: string;
  reason?: RendezvousFailureReason;
}

/** Runtime-pushed rendezvous event. */
export type RendezvousEvent =
  | RendezvousStateEvent
  | RendezvousRequestEvent
  | RendezvousPeerEvent
  | RendezvousMessageEvent
  | RendezvousBytesEvent
  | RendezvousStatsEvent
  | RendezvousInviteEvent
  | RendezvousClosedEvent;

/** Error shape carried by a rejected rendezvous request. */
export interface RendezvousFailure {
  /** Human-readable diagnostic from the runtime. */
  message: string;
  /** Machine-readable reason. */
  reason: RendezvousFailureReason;
}

/** Runtime API mounted at `window.napplet.rendezvous`. */
export interface RendezvousApi {
  info(): Promise<RendezvousInfo>;
  host(request: RendezvousHostRequest): Promise<RendezvousHostResult>;
  update(sessionId: string, patch: RendezvousListingPatch): Promise<RendezvousSessionResult>;
  list(query: RendezvousListQuery): Promise<RendezvousListingPage>;
  join(request: RendezvousJoinRequest): Promise<RendezvousJoinResult>;
  invite(sessionId: string, request?: RendezvousInviteRequest): Promise<RendezvousInviteResult>;
  admit(sessionId: string, requestId: string, accept: boolean): Promise<RendezvousAdmitResult>;
  /** Resolves once locally queued; broadcasts when `to` is omitted. */
  send(sessionId: string, payload: unknown, to?: string): Promise<void>;
  sendBytes(sessionId: string, bytes: RendezvousBytes, to?: string): Promise<void>;
  close(sessionId: string, reason?: string): Promise<void>;
  /** Local listener only; sends no wire message. */
  onEvent(handler: (event: RendezvousEvent) => void): Subscription;
}
