// Snapshot signed relay events for offline catalog rendering. No signing or execution.
import { createRequire } from 'node:module';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { collectLabels } from './lib/napshot-labels.mjs';
import { pageManifests } from './lib/manifest-pager.mjs';
import { mergeEvents, newestPerAddress } from './lib/snapshot-merge.mjs';
const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { validateEvent, verifyEvent } = require('nostr-tools/pure');
const config = JSON.parse(await readFile(new URL('../apps/web/src/data/discovery.json', import.meta.url), 'utf8'));
const MANIFEST_KINDS = [5129, 15129, 35129];
const APPLICATION_KIND = 32267;
const PROFILE_KIND = 0;
const MAX_EVENTS = config.maxEvents ?? 2000;

/** One bounded request; resolves with verified events and whether the relay reached EOSE. */
function request(url, filter) {
  return new Promise(resolve => {
    const events = [];
    const socket = new WebSocket(url);
    let ended = false;
    function finish(ok) { if (ended) return; ended = true; clearTimeout(timer); socket.close(); resolve({ events, ok }); }
    const timer = setTimeout(() => finish(false), config.timeoutMs);
    socket.onopen = () => socket.send(JSON.stringify(['REQ', 'showcase', filter]));
    socket.onerror = () => finish(false);
    socket.onclose = () => finish(false);
    socket.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > 100000) return;
      try {
        const [type, subscription, event] = JSON.parse(data);
        if (subscription !== 'showcase') return;
        if (type === 'EOSE') return finish(true);
        if (type !== 'EVENT' || !validateEvent(event) || !verifyEvent(event) || events.length >= config.limit) return;
        events.push(event);
      } catch { /* Ignore non-event relay frames. */ }
    };
  });
}

// Each relay is paged independently and exhaustively (see pageManifests): `request` drops oversized frames, so a
// short page is not the end of a relay's history.
const results = await Promise.all(config.relays.map(url => pageManifests(request, { url, kinds: MANIFEST_KINDS, limit: config.limit, maxEvents: MAX_EVENTS })));
if (!results.some(result => result.ok)) throw new Error('No relay completed a query; existing snapshot retained.');
// Relays fail independently, so the pass is merged into the saved snapshot (see mergeEvents): a release only a failed
// relay holds is kept, and a scheduled refresh can add and supersede releases without shrinking the collection.
const output = new URL('../apps/web/src/data/discovered-apps.json', import.meta.url);
let saved = {};
try { saved = JSON.parse(await readFile(output, 'utf8')); } catch { saved = {}; }
const fresh = new Map(results.flatMap(result => result.events).map(event => [event.id, event]));
const events = new Map(mergeEvents(saved.events ?? [], [...fresh.values()]).map(event => [event.id, event]));

// Application listings (kind 32267) by the same publishers supply fallback artwork; they are a separate proposal.
// Their kind 0 profiles (NIP-01) name the signing key beside it for display; the key stays the publisher identity.
const authors = [...new Set([...events.values()].map(event => event.pubkey))];
const applications = new Map();
const profiles = new Map();
for (let index = 0; index < authors.length; index += 50) {
  const slice = authors.slice(index, index + 50);
  const listings = await Promise.all(config.relays.map(url => request(url, { kinds: [PROFILE_KIND, APPLICATION_KIND], authors: slice, limit: config.limit })));
  for (const event of listings.flatMap(result => result.events)) {
    const key = event.kind === PROFILE_KIND ? event.pubkey : `${event.pubkey}:${event.tags.find(tag => tag[0] === 'd')?.[1] ?? ''}`;
    const newest = event.kind === PROFILE_KIND ? profiles : applications;
    const old = newest.get(key);
    if (!old || event.created_at > old.created_at) newest.set(key, event);
  }
}
// Listing requests are not paged, so a pass can miss a listing or profile; the newest saved one is kept.
const mergedApplications = [...newestPerAddress([...(saved.applications ?? []), ...applications.values()]).values()];
const mergedProfiles = [...newestPerAddress([...(saved.profiles ?? []), ...profiles.values()]).values()];

// Napshot screenshot labels (NIP-32 kind 1985, profile owned by napplet/napshot) for root and named
// releases, requested by exact manifest id from explicitly trusted signers only. The browser re-verifies
// every label. Batches are paged with `until`, previously saved trusted labels are kept so a partial
// pass cannot remove shipped previews, and a pass no relay answers aborts with the snapshot intact.
const previousLabels = saved.labels ?? [];
const labelers = config.screenshotLabelers ?? [];
const targets = [...events.values()].filter(event => event.kind !== 5129).map(event => event.id);
const pass = await collectLabels(request, { relays: config.relays, labelers, targets, previous: previousLabels, limit: config.limit });
if (pass.batches && !pass.complete) throw new Error('No relay completed a label query; existing snapshot retained.');
const labels = pass.labels;

const temporary = new URL(`${output.href}.tmp`);
const byTime = (a, b) => b.created_at - a.created_at || a.id.localeCompare(b.id);
await writeFile(temporary, JSON.stringify({
  checkedAt: new Date().toISOString(), relays: config.relays,
  events: [...events.values()].sort(byTime), applications: mergedApplications.sort(byTime), profiles: mergedProfiles.sort(byTime), labels: [...labels].sort(byTime),
}, null, 2) + '\n');
await rename(temporary, output);
console.log(`Saved ${events.size} signed manifests (${fresh.size} from relays this pass), ${mergedApplications.length} listings, ${mergedProfiles.length} publisher profiles and ${labels.length} screenshot labels. ${JSON.stringify(results.map(({ url, ok, events }) => ({ url, ok, events: events.length })))}`);
