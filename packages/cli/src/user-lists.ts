/**
 * Signer-published relay and Blossom server lists used as extra deploy targets.
 *
 * NIP-65 kind 10002 names the relays an author writes to (their outbox), and BUD-03
 * kind 10063 names the Blossom servers an author stores blobs on. Deploy publishes
 * to and mirrors onto these best-effort; they never replace the configured targets.
 *
 * @module
 */

import { isServerOrigin } from "./deploy-network.ts";
import { networkRelayPool } from "./network.ts";
import { BLOSSOM_SERVER_LIST_KIND } from "./suggestions.ts";

export const NIP65_RELAY_LIST_KIND = 10002;

/** Relays that index replaceable user lists, queried alongside the configured relays. */
export const DEFAULT_LOOKUP_RELAYS = [
  "wss://purplepag.es",
  "wss://user.kindpag.es",
  "wss://indexer.coracle.social",
] as const;

/** Extra deploy targets taken from the signer's own lists. */
export interface UserDeployTargets {
  /** NIP-65 write relays not already configured. */
  outboxRelays: string[];
  /** BUD-03 Blossom servers not already configured. */
  mirrorServers: string[];
  /** Human-readable notes about lists that were missing or unreadable. */
  warnings: string[];
}

interface ListEvent {
  kind: number;
  pubkey?: string;
  created_at: number;
  tags: string[][];
}

interface ListQueryPool {
  querySync(
    relays: string[],
    filter: Record<string, unknown>,
    params?: { maxWait?: number; label?: string },
  ): Promise<unknown[]>;
  close?: (relays: string[]) => void;
  destroy?: () => void;
}

/** Options for {@link fetchUserDeployTargets}. */
export interface FetchUserDeployTargetsOptions {
  /** Configured relays: queried for the lists and excluded from the outbox targets. */
  relays: readonly string[];
  /** Configured Blossom servers, excluded from the mirror targets. */
  blossomServers: readonly string[];
  /** Look up NIP-65 write relays. Defaults to true. */
  outbox?: boolean;
  /** Look up BUD-03 Blossom servers. Defaults to true. */
  mirror?: boolean;
  /** Additional lookup relays; defaults to {@link DEFAULT_LOOKUP_RELAYS}. */
  lookupRelays?: readonly string[];
  pool?: ListQueryPool;
  maxWait?: number;
}

/**
 * Look up the signer's NIP-65 outbox relays and BUD-03 Blossom servers.
 * Lookup failures become warnings; this never throws.
 * @param pubkey Hex public key of the deploy signer.
 * @param options Configured targets, toggles, and test seams.
 * @returns Outbox relays and mirror servers that are not already configured.
 * @example await fetchUserDeployTargets(signer.pubkey, { relays: config.relays, blossomServers })
 */
export async function fetchUserDeployTargets(
  pubkey: string,
  options: FetchUserDeployTargetsOptions,
): Promise<UserDeployTargets> {
  const outbox = options.outbox !== false;
  const mirror = options.mirror !== false;
  const kinds = [...(outbox ? [NIP65_RELAY_LIST_KIND] : []), ...(mirror ? [BLOSSOM_SERVER_LIST_KIND] : [])];
  const result: UserDeployTargets = { outboxRelays: [], mirrorServers: [], warnings: [] };
  if (!kinds.length) return result;
  const relays = uniqueBy(
    [...options.relays, ...(options.lookupRelays ?? DEFAULT_LOOKUP_RELAYS)],
    normalizeRelayUrl,
  );
  const pool = options.pool ?? networkRelayPool() as ListQueryPool;
  let events: unknown[];
  try {
    events = await pool.querySync(relays, { kinds, authors: [pubkey] }, {
      maxWait: options.maxWait ?? 4000,
      label: "napplet-deploy-user-lists",
    });
  } catch (error) {
    result.warnings.push(`could not look up the signer's relay and server lists: ${error instanceof Error ? error.message : String(error)}`);
    return result;
  } finally {
    if (!options.pool) {
      try { pool.close?.(relays); } catch { /* best-effort */ }
      try { pool.destroy?.(); } catch { /* best-effort */ }
    }
  }
  if (outbox) {
    const list = newestEvent(events, NIP65_RELAY_LIST_KIND, pubkey);
    if (!list) result.warnings.push("no NIP-65 relay list (kind 10002) found for the signer");
    else result.outboxRelays = excluding(outboxRelaysFrom(list), options.relays, normalizeRelayUrl);
  }
  if (mirror) {
    const list = newestEvent(events, BLOSSOM_SERVER_LIST_KIND, pubkey);
    if (!list) result.warnings.push("no Blossom server list (kind 10063) found for the signer");
    else result.mirrorServers = excluding(blossomServersFrom(list), options.blossomServers, normalizeServerUrl);
  }
  return result;
}

/**
 * Read NIP-65 write relays: `r` tags with no marker or the `write` marker.
 * @param event Kind 10002 relay list event.
 * @returns Unique relay URLs in tag order.
 * @example outboxRelaysFrom({ kind: 10002, created_at: 0, tags: [["r", "wss://a.example", "write"]] })
 */
export function outboxRelaysFrom(event: Pick<ListEvent, "tags">): string[] {
  const relays = event.tags
    .filter((tag) => tag[0] === "r" && typeof tag[1] === "string" && (tag[2] === undefined || tag[2] === "write"))
    .map((tag) => tag[1].trim())
    .filter((url) => /^wss?:\/\/[^\s]+$/i.test(url) && canParse(url));
  return uniqueBy(relays, normalizeRelayUrl);
}

/**
 * Read BUD-03 Blossom server origins from `server` tags.
 * @param event Kind 10063 server list event.
 * @returns Unique, valid server origins in tag order (most trusted first).
 * @example blossomServersFrom({ kind: 10063, created_at: 0, tags: [["server", "https://cdn.example"]] })
 */
export function blossomServersFrom(event: Pick<ListEvent, "tags">): string[] {
  const servers = event.tags
    .filter((tag) => tag[0] === "server" && typeof tag[1] === "string")
    .map((tag) => tag[1].trim())
    .filter(isServerOrigin);
  return uniqueBy(servers, normalizeServerUrl);
}

function newestEvent(events: readonly unknown[], kind: number, pubkey: string): ListEvent | undefined {
  let newest: ListEvent | undefined;
  for (const value of events) {
    if (!value || typeof value !== "object") continue;
    const event = value as Partial<ListEvent>;
    if (event.kind !== kind || typeof event.created_at !== "number" || !Array.isArray(event.tags)) continue;
    if (event.pubkey !== undefined && event.pubkey !== pubkey) continue;
    const tags = event.tags.filter((tag): tag is string[] =>
      Array.isArray(tag) && tag.every((part) => typeof part === "string")
    );
    if (!newest || event.created_at > newest.created_at) newest = { kind, created_at: event.created_at, tags };
  }
  return newest;
}

function excluding(values: readonly string[], configured: readonly string[], key: (value: string) => string): string[] {
  const taken = new Set(configured.map(key));
  return values.filter((value) => !taken.has(key(value)));
}

function uniqueBy(values: readonly string[], key: (value: string) => string): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const id = key(value);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function normalizeRelayUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.protocol}//${url.host}${path}${url.search}`.toLowerCase();
  } catch {
    return value.trim().toLowerCase();
  }
}

function normalizeServerUrl(value: string): string {
  try {
    return new URL(value.trim()).origin.toLowerCase();
  } catch {
    return value.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function canParse(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}
