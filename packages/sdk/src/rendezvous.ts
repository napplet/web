/**
 * Cross-shell live sessions and rendezvous. The runtime owns signaling, discovery,
 * NAT traversal, consent, and peer connections; napplets exchange untrusted
 * application payloads over endpoint-scoped sessions.
 *
 * Provisional: built against the NAP-RENDEZVOUS proposal
 * (https://github.com/napplet/naps/pull/163), which is not on the NAP track yet.
 *
 * @module
 */
import type { RendezvousApi } from '@napplet/core';
import { requireDomain } from './require-napplet.js';

/**
 * Delegate rendezvous operations to the current injected runtime.
 * @example
 * ```ts
 * import { rendezvous } from '@napplet/sdk';
 *
 * const { session } = await rendezvous.host({ protocol: 'whiteboard/1' });
 * rendezvous.onEvent((event) => { if (event.type === 'message') draw(event.payload); });
 * await rendezvous.send(session.id, { stroke });
 * ```
 */
export const rendezvous: RendezvousApi = {
  /** Delegate `info`. @returns Runtime result. */
  info(): ReturnType<RendezvousApi['info']> {
    return requireDomain('rendezvous').info();
  },
  /** Delegate `host`. @param args Operation arguments. @returns Runtime result. */
  host(...args: Parameters<RendezvousApi['host']>): ReturnType<RendezvousApi['host']> {
    return requireDomain('rendezvous').host(...args);
  },
  /** Delegate `update`. @param args Operation arguments. @returns Runtime result. */
  update(...args: Parameters<RendezvousApi['update']>): ReturnType<RendezvousApi['update']> {
    return requireDomain('rendezvous').update(...args);
  },
  /** Delegate `list`. @param args Operation arguments. @returns Runtime result. */
  list(...args: Parameters<RendezvousApi['list']>): ReturnType<RendezvousApi['list']> {
    return requireDomain('rendezvous').list(...args);
  },
  /** Delegate `join`. @param args Operation arguments. @returns Runtime result. */
  join(...args: Parameters<RendezvousApi['join']>): ReturnType<RendezvousApi['join']> {
    return requireDomain('rendezvous').join(...args);
  },
  /** Delegate `invite`. @param args Operation arguments. @returns Runtime result. */
  invite(...args: Parameters<RendezvousApi['invite']>): ReturnType<RendezvousApi['invite']> {
    return requireDomain('rendezvous').invite(...args);
  },
  /** Delegate `admit`. @param args Operation arguments. @returns Runtime result. */
  admit(...args: Parameters<RendezvousApi['admit']>): ReturnType<RendezvousApi['admit']> {
    return requireDomain('rendezvous').admit(...args);
  },
  /** Delegate `send`. @param args Operation arguments. @returns Runtime result. */
  send(...args: Parameters<RendezvousApi['send']>): ReturnType<RendezvousApi['send']> {
    return requireDomain('rendezvous').send(...args);
  },
  /** Delegate `sendBytes`. @param args Operation arguments. @returns Runtime result. */
  sendBytes(...args: Parameters<RendezvousApi['sendBytes']>): ReturnType<RendezvousApi['sendBytes']> {
    return requireDomain('rendezvous').sendBytes(...args);
  },
  /** Delegate `close`. @param args Operation arguments. @returns Runtime result. */
  close(...args: Parameters<RendezvousApi['close']>): ReturnType<RendezvousApi['close']> {
    return requireDomain('rendezvous').close(...args);
  },
  /** Delegate `onEvent`. @param args Operation arguments. @returns Runtime result. */
  onEvent(...args: Parameters<RendezvousApi['onEvent']>): ReturnType<RendezvousApi['onEvent']> {
    return requireDomain('rendezvous').onEvent(...args);
  },
};

export type * from '@napplet/nap/rendezvous/types';
export { RENDEZVOUS_FAILURE_REASONS } from '@napplet/nap/rendezvous/types';
export {
  isRendezvousFailure,
  rendezvousInfo,
  rendezvousInfo as info,
  rendezvousHost,
  rendezvousHost as host,
  rendezvousUpdate,
  rendezvousUpdate as update,
  rendezvousList,
  rendezvousList as list,
  rendezvousJoin,
  rendezvousJoin as join,
  rendezvousInvite,
  rendezvousInvite as invite,
  rendezvousAdmit,
  rendezvousAdmit as admit,
  rendezvousSend,
  rendezvousSend as send,
  rendezvousSendBytes,
  rendezvousSendBytes as sendBytes,
  rendezvousClose,
  rendezvousClose as close,
  rendezvousOnEvent,
  rendezvousOnEvent as onEvent,
} from '@napplet/nap/rendezvous/sdk';
