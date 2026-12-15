/**
 * Napplet NAP rendezvous sdk entrypoint: named helpers wrapping `window.napplet.rendezvous`.
 *
 * @module
 */
import type {
  NappletGlobal,
  RendezvousAdmitResult,
  RendezvousApi,
  RendezvousBytes,
  RendezvousEvent,
  RendezvousFailure,
  RendezvousHostRequest,
  RendezvousHostResult,
  RendezvousInfo,
  RendezvousInviteRequest,
  RendezvousInviteResult,
  RendezvousJoinRequest,
  RendezvousJoinResult,
  RendezvousListingPage,
  RendezvousListingPatch,
  RendezvousListQuery,
  RendezvousSessionResult,
  Subscription,
} from '@napplet/core';
import { RENDEZVOUS_FAILURE_REASONS } from './types.js';

function requireRendezvous(): RendezvousApi {
  const runtime = (window as Window & { napplet?: NappletGlobal }).napplet;
  if (!runtime?.rendezvous) {
    throw new Error('window.napplet.rendezvous is unavailable -- runtime did not inject this domain');
  }
  return runtime.rendezvous;
}

/**
 * Recognize a rejection carrying a rendezvous `reason`, across bundle boundaries.
 *
 * @param error Any caught value.
 * @returns `true` when `error` has a known `reason` and a text `message`.
 * @example
 * ```ts
 * try { await rendezvousJoin(request); } catch (error) {
 *   if (isRendezvousFailure(error) && error.reason === 'privacy unsupported') offerDirect();
 * }
 * ```
 */
export function isRendezvousFailure(error: unknown): error is Error & RendezvousFailure {
  if (!error || typeof error !== 'object') return false;
  const record = error as Record<string, unknown>;
  return typeof record.reason === 'string'
    && (RENDEZVOUS_FAILURE_REASONS as readonly string[]).includes(record.reason)
    && typeof record.message === 'string';
}

/**
 * Read runtime capabilities.
 * @returns Features and limits.
 * @example const { features } = await rendezvousInfo();
 */
export function rendezvousInfo(): Promise<RendezvousInfo> {
  return requireRendezvous().info();
}

/**
 * Host a live session.
 * @param request Host request.
 * @returns The session snapshot.
 * @example const { session } = await rendezvousHost({ protocol: 'whiteboard/1' });
 */
export function rendezvousHost(request: RendezvousHostRequest): Promise<RendezvousHostResult> {
  return requireRendezvous().host(request);
}

/**
 * Update a hosted session's listing.
 * @param sessionId Hosted session id.
 * @param patch Listing fields.
 * @returns The session snapshot.
 * @example await rendezvousUpdate(session.id, { status: 'full' });
 */
export function rendezvousUpdate(sessionId: string, patch: RendezvousListingPatch): Promise<RendezvousSessionResult> {
  return requireRendezvous().update(sessionId, patch);
}

/**
 * Discover live sessions.
 * @param query Discovery query.
 * @returns A listing page.
 * @example const { listings } = await rendezvousList({ protocol: 'whiteboard/1' });
 */
export function rendezvousList(query: RendezvousListQuery): Promise<RendezvousListingPage> {
  return requireRendezvous().list(query);
}

/**
 * Join a session.
 * @param request Join request with exactly one target.
 * @returns The session snapshot.
 * @example await rendezvousJoin({ listingId: listing.id });
 */
export function rendezvousJoin(request: RendezvousJoinRequest): Promise<RendezvousJoinResult> {
  return requireRendezvous().join(request);
}

/**
 * Invite recipients to a hosted session.
 * @param sessionId Hosted session id.
 * @param request Optional invite options.
 * @returns Invite status.
 * @example await rendezvousInvite(session.id);
 */
export function rendezvousInvite(sessionId: string, request?: RendezvousInviteRequest): Promise<RendezvousInviteResult> {
  return requireRendezvous().invite(sessionId, request);
}

/**
 * Decide a pending admission request.
 * @param sessionId Hosted session id.
 * @param requestId Request id from a `request` event.
 * @param accept Whether to admit.
 * @returns Terminal admission status.
 * @example await rendezvousAdmit(event.sessionId, event.requestId, false);
 */
export function rendezvousAdmit(sessionId: string, requestId: string, accept: boolean): Promise<RendezvousAdmitResult> {
  return requireRendezvous().admit(sessionId, requestId, accept);
}

/**
 * Send an application payload.
 * @param sessionId Session id.
 * @param payload Application payload.
 * @param to Optional peer id; omitted broadcasts.
 * @returns Promise resolving once queued.
 * @example await rendezvousSend(session.id, { hello: true });
 */
export function rendezvousSend(sessionId: string, payload: unknown, to?: string): Promise<void> {
  return requireRendezvous().send(sessionId, payload, to);
}

/**
 * Send one byte sequence.
 * @param sessionId Session id.
 * @param bytes Canonical padded base64 text.
 * @param to Optional peer id; omitted broadcasts.
 * @returns Promise resolving once queued.
 * @example await rendezvousSendBytes(session.id, 'AAEC/w==');
 */
export function rendezvousSendBytes(sessionId: string, bytes: RendezvousBytes, to?: string): Promise<void> {
  return requireRendezvous().sendBytes(sessionId, bytes, to);
}

/**
 * Close a session.
 * @param sessionId Session id.
 * @param reason Optional reason text.
 * @returns Promise resolving when closed.
 * @example await rendezvousClose(session.id, 'done');
 */
export function rendezvousClose(sessionId: string, reason?: string): Promise<void> {
  return requireRendezvous().close(sessionId, reason);
}

/**
 * Listen for runtime-pushed rendezvous events.
 * @param handler Event handler.
 * @returns Subscription handle.
 * @example const sub = rendezvousOnEvent((event) => console.log(event.type));
 */
export function rendezvousOnEvent(handler: (event: RendezvousEvent) => void): Subscription {
  return requireRendezvous().onEvent(handler);
}
