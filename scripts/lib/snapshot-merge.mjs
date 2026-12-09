// Merge a fresh relay pass into the saved showcase snapshot, used by scripts/refresh-showcase-apps.mjs.
// Relays fail or time out independently, so an event that only an unreachable relay holds would vanish from a
// snapshot built from one pass alone. Keeping what was saved, as the Napshot label pass already does, means a
// scheduled refresh can add and supersede releases but a flaky relay cannot shrink the collection.

/**
 * The replaceable address an event occupies under NIP-01's kind ranges, or its id when it is not replaceable.
 * Root (15129) and named (35129) releases, profiles (0) and listings (32267) are replaceable; 5129 snapshots are
 * independent releases and keyed by id.
 * @param {{ id: string, kind: number, pubkey: string, tags: string[][] }} event A signed event.
 * @returns {string} `kind:pubkey:d` for addressable kinds, `kind:pubkey` for replaceable kinds, else the event id.
 * @example addressOf({ id: 'e1', kind: 35129, pubkey: 'p', tags: [['d', 'notes']] }); // '35129:p:notes'
 */
export function addressOf(event) {
  if (event.kind === 0 || event.kind === 3 || (event.kind >= 10000 && event.kind < 20000)) return `${event.kind}:${event.pubkey}`;
  if (event.kind >= 30000 && event.kind < 40000) return `${event.kind}:${event.pubkey}:${event.tags.find(tag => tag[0] === 'd')?.[1] ?? ''}`;
  return event.id;
}

/**
 * Reduce events to the newest one per replaceable address (lowest id on a tie); non-replaceable events stay distinct.
 * @param {object[]} events Signed events, in any order.
 * @returns {Map<string, object>} The newest event for each address, keyed by addressOf.
 * @example const listings = [...newestPerAddress([...saved.applications, ...fresh]).values()];
 */
export function newestPerAddress(events) {
  const newest = new Map();
  for (const event of events) {
    const key = addressOf(event);
    const old = newest.get(key);
    if (!old || event.created_at > old.created_at || (event.created_at === old.created_at && event.id < old.id)) newest.set(key, event);
  }
  return newest;
}

/**
 * Merge a relay pass into saved manifests. Every fresh event is kept as the relays served it, including older
 * revisions a relay still holds, so the page's NIP-77 reconciliation does not download them again on every scan. A
 * saved event the pass missed is kept while it is still the newest event at its replaceable address (or is not
 * replaceable), so a release held only by a relay that failed this pass survives; a saved revision that something
 * newer supersedes and no relay served any more is dropped.
 * @param {object[]} previous Events from the saved snapshot.
 * @param {object[]} fresh Events from this relay pass.
 * @returns {object[]} Fresh events plus the saved events still current at their address, unique by id.
 * @example const events = mergeEvents(saved.events, [...fresh.values()]);
 */
export function mergeEvents(previous, fresh) {
  const newest = newestPerAddress([...previous, ...fresh]);
  const merged = new Map(fresh.map(event => [event.id, event]));
  for (const event of previous) if (newest.get(addressOf(event)) === event) merged.set(event.id, event);
  return [...merged.values()];
}
