import { Relay, type RelayInformation } from "applesauce-relay";
import { RelayPool } from "applesauce-relay/pool";
import { NostrConnectSigner } from "applesauce-signers";
import { activeProxy, networkFetch, networkWebSocket } from "./network.ts";

let sharedPool: RelayPool | undefined;
const directInformationDocument = Relay.fetchInformationDocument;

/**
 * Fetch a relay's NIP-11 document through the configured proxy, as applesauce does directly: null on any failure
 * or after 10 seconds, so a relay without one still connects.
 * @param url Relay WebSocket URL.
 * @returns A promise of the information document, or of null; it never rejects.
 * @example await proxiedInformationDocument("wss://relay.example")
 */
export async function proxiedInformationDocument(url: string): Promise<RelayInformation | null> {
  const http = new URL(url);
  if (http.protocol === "ws:") http.protocol = "http:";
  if (http.protocol === "wss:") http.protocol = "https:";
  try {
    const response = await networkFetch(http, {
      headers: { Accept: "application/nostr+json" },
      signal: AbortSignal.timeout(10_000),
    });
    return await response.json() as RelayInformation;
  } catch {
    return null;
  }
}

/** Ensure applesauce NIP-46 signers use the same RelayPool path as nsyte, through the configured proxy if any. */
export function ensureNostrConnectPool(): RelayPool {
  if (!sharedPool) {
    // Applesauce fetches each relay's NIP-11 document on connect with the global fetch; route it like the socket.
    Relay.fetchInformationDocument = activeProxy() ? proxiedInformationDocument : directInformationDocument;
    // No liveness sources: CLI signer flows start from a cold pool, and the pool must include relays that have
    // not connected yet, or the first NIP-46 publish/subscription is a no-op. (The v5 pool needed a flag to stop
    // skipping not-yet-ready relays; in v7 skipping only happens through opt-in liveness sources.)
    sharedPool = new RelayPool({ WebSocket: networkWebSocket() });
  }
  NostrConnectSigner.pool = sharedPool;
  return sharedPool;
}

/** Close the shared NIP-46 relay pool after a CLI signer flow settles. */
export function closeNostrConnectPool(): void {
  const pool = sharedPool;
  if (!pool) return;
  const relayUrls = Array.from(pool.relays.keys());
  for (const relay of relayUrls) pool.remove(relay, true);
  if (NostrConnectSigner.pool === pool) NostrConnectSigner.pool = undefined;
  Relay.fetchInformationDocument = directInformationDocument;
  sharedPool = undefined;
}
