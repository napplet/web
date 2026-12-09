// Unit tests for the pure manifest paging, snapshot merge and Napshot label collection used by scripts/refresh-showcase-apps.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { collectLabels, LABEL_BATCH } from './lib/napshot-labels.mjs';
import { pageManifests } from './lib/manifest-pager.mjs';
import { addressOf, mergeEvents, newestPerAddress } from './lib/snapshot-merge.mjs';

const manifest = (index, created) => ({ id: `m${index}`, kind: 35129, created_at: created, pubkey: 'p'.repeat(64), tags: [['d', `app-${index}`]] });
/** A relay whose history is `events` (newest first) and which serves `limit` per page, hiding `dropped` ids as an oversized frame would be. */
const history = (events, dropped = []) => async (_url, filter) => ({ ok: true, events: events.filter(event => event.created_at <= (filter.until ?? Infinity)).slice(0, filter.limit).filter(event => !dropped.includes(event.id)) });

test('pageManifests keeps paging past a page the request shortened and stops only on an empty page', async () => {
  // Three full pages of two, with the oldest event of the first page dropped as an oversized frame would be: the
  // inclusive re-read of that boundary adds nothing, so the walk steps past the second instead of giving up.
  const events = [manifest(0, 60), manifest(1, 50), manifest(2, 40), manifest(3, 30), manifest(4, 20), manifest(5, 10)];
  const calls = [];
  const request = async (url, filter) => { calls.push(filter.until); return history(events, ['m1'])(url, filter); };
  const { ok, events: found } = await pageManifests(request, { url: 'wss://one.example', kinds: [35129], limit: 2, maxEvents: 100 });
  assert.equal(ok, true);
  assert.deepEqual(found.map(event => event.id), ['m0', 'm2', 'm3', 'm4', 'm5'], 'every event behind the short page is still collected');
  assert.deepEqual(calls, [undefined, 60, 59, 40, 30, 20, 10, 9], 'each page re-reads the previous oldest timestamp inclusively, steps past a boundary that adds nothing, and ends on an empty page');
});

test('pageManifests does not skip manifests sharing the page-boundary second', async () => {
  const events = [manifest(0, 60), manifest(1, 50), manifest(2, 50), manifest(3, 40)];
  const { events: found } = await pageManifests(history(events), { url: 'wss://one.example', kinds: [35129], limit: 2, maxEvents: 100 });
  // The first page ends at 50 with one of the two events at that second; re-reading 50 inclusively yields the other.
  assert.deepEqual(found.map(event => event.id).sort(), ['m0', 'm1', 'm2', 'm3']);
});

test('pageManifests stops at the cap and reports a relay that never reached EOSE', async () => {
  const events = Array.from({ length: 10 }, (_, index) => manifest(index, 100 - index));
  const capped = await pageManifests(history(events), { url: 'wss://one.example', kinds: [35129], limit: 3, maxEvents: 5 });
  assert.equal(capped.events.length, 5, 'the cap is checked between pages: three new, then two more past the inclusive boundary');
  const failed = await pageManifests(async () => ({ ok: false, events: [] }), { url: 'wss://two.example', kinds: [35129], limit: 3, maxEvents: 5 });
  assert.deepEqual(failed, { url: 'wss://two.example', ok: false, events: [] });
  const interrupted = await pageManifests(async (_url, filter) => (filter.until === undefined ? { ok: true, events: events.slice(0, 3) } : { ok: false, events: [] }), { url: 'wss://three.example', kinds: [35129], limit: 3, maxEvents: 50 });
  assert.equal(interrupted.ok, true, 'one completed page counts the relay as having answered');
  assert.equal(interrupted.events.length, 3, 'what was seen is kept when a later page fails');
});

const labelers = ['a'.repeat(64)];
const stranger = 'f'.repeat(64);
const target = (index) => `${index}`.padStart(64, '0');
const label = (pubkey, index, created = 100) => ({ id: `${pubkey}:${index}`, pubkey, created_at: created, tags: [['e', target(index)]] });
const fillers = (count, start = 0) => Array.from({ length: count }, (_, offset) => label(stranger, start + offset));

test('collectLabels batches every target and keeps each request within the batch size', async () => {
  const requests = [];
  const request = async (url, filter) => { requests.push({ url, filter }); return { events: [], ok: url === 'wss://one.example' }; };
  const targets = Array.from({ length: LABEL_BATCH * 2 + 7 }, (_, index) => target(index));
  const { labels, complete, batches } = await collectLabels(request, { relays: ['wss://one.example', 'wss://two.example'], labelers, targets, limit: 80 });
  assert.equal(batches, 3);
  assert.equal(complete, 3);
  assert.equal(labels.length, 0);
  // Each batch is asked of every relay, in target order, with the trust and namespace filters.
  const first = requests.filter(({ filter }) => filter['#e'][0] === target(0));
  assert.deepEqual(first.map(({ url }) => url), ['wss://one.example', 'wss://two.example']);
  const seen = new Set(requests.map(({ filter }) => JSON.stringify(filter['#e'])));
  assert.equal(seen.size, 3);
  for (const { filter } of requests) {
    assert.equal(filter.kinds[0], 1985);
    assert.deepEqual(filter.authors, labelers);
    assert.deepEqual(filter['#L'], ['#screenshot']);
    assert.ok(filter['#e'].length <= LABEL_BATCH);
    assert.equal(filter.limit, 80);
    assert.equal(filter.until, undefined);
  }
  const union = new Set(requests.flatMap(({ filter }) => filter['#e']));
  assert.equal(union.size, targets.length);
});

test('collectLabels pages a full relay page with until until a page comes back short', async () => {
  const calls = [];
  const trusted = label(labelers[0], 0, 50);
  const request = async (url, filter) => {
    calls.push(filter);
    // A full page of untrusted filler first, then the trusted label on the older page.
    return calls.length === 1 ? { events: fillers(80, 1), ok: true } : { events: [trusted], ok: true };
  };
  const { labels, complete } = await collectLabels(request, { relays: ['wss://one.example'], labelers, targets: [target(0)], limit: 80 });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].until, undefined);
  assert.equal(calls[1].until, 100, 'the next page re-reads the full page\u2019s oldest timestamp inclusively');
  assert.equal(complete, 1);
  assert.deepEqual(labels, [trusted]);
});

test('collectLabels keeps previous trusted labels and drops untrusted ones, new and saved', async () => {
  const saved = label(labelers[0], 1, 90);
  const request = async () => ({ events: [label(stranger, 0)], ok: true });
  const { labels, complete } = await collectLabels(request, { relays: ['wss://one.example'], labelers, targets: [target(0)], previous: [saved, label(stranger, 2)], limit: 80 });
  assert.deepEqual(labels, [saved]);
  assert.equal(complete, 1);
});

test('collectLabels pages unequal relay histories independently and merges duplicate events', async () => {
  const newer = [label(labelers[0], 0, 100), label(labelers[0], 1, 90), label(labelers[0], 2, 80)];
  const older = label(labelers[0], 3, 10);
  const histories = { first: newer, second: [older], third: [newer[0]] };
  const calls = [];
  const request = async (url, filter) => {
    calls.push([url, filter.until]);
    return { events: histories[url].filter(event => event.created_at <= (filter.until ?? Infinity)).slice(0, filter.limit), ok: true };
  };
  const { labels, complete } = await collectLabels(request, { relays: Object.keys(histories), labelers, targets: [target(0)], limit: 2 });
  assert.deepEqual(labels.map(event => event.id).sort(), [...newer, older].map(event => event.id).sort());
  assert.deepEqual(calls.filter(([url]) => url === 'first'), [['first', undefined], ['first', 90], ['first', 80]]);
  assert.equal(calls.filter(([url]) => url === 'second').length, 1);
  assert.equal(calls.filter(([url]) => url === 'third').length, 1);
  assert.equal(complete, 1);
});

test('collectLabels reports a batch whose single target saturates one timestamp as incomplete', async () => {
  // Every page is full of labels at one second, so the boundary can never be proven exhausted.
  const crowded = Array.from({ length: 4 }, (_, index) => label(labelers[0], index, 70));
  const request = async (_url, filter) => ({ events: crowded.slice(0, filter.limit), ok: true });
  const { labels, complete } = await collectLabels(request, { relays: ['first'], labelers, targets: [target(0)], limit: 2 });
  assert.equal(complete, 0);
  assert.equal(labels.length, 2, 'what was seen is still kept');
});

test('collectLabels does not count an interrupted later page as a completed relay history', async () => {
  const previous = [label(labelers[0], 9)];
  const firstPage = [label(labelers[0], 0, 100), label(labelers[0], 1, 90)];
  const request = async (_url, filter) => ({ events: filter.until === undefined ? firstPage : [], ok: filter.until === undefined });
  const { labels, complete } = await collectLabels(request, { relays: ['first'], labelers, targets: [target(0)], previous, limit: 2 });
  assert.equal(complete, 0);
  assert.equal(labels.length, 3, 'partial results preserve previously saved labels');
});

test('collectLabels reports a pass no relay completed so the caller can keep the existing snapshot', async () => {
  const request = async () => ({ events: [], ok: false });
  const previous = [label(labelers[0], 3)];
  const { labels, complete, batches } = await collectLabels(request, { relays: ['wss://one.example'], labelers, targets: [target(0)], previous, limit: 80 });
  assert.equal(complete, 0);
  assert.equal(batches, 1);
  // The previous trusted labels survive a total failure; the script refuses to write without them.
  assert.deepEqual(labels, previous);
});

test('collectLabels without labelers or targets passes the previous trusted labels through', async () => {
  const request = async () => { throw new Error('no request may be made'); };
  const previous = [label(labelers[0], 4), label(stranger, 5)];
  // No labelers configured: an empty list trusts nobody, so saved labels are not carried.
  const empty = await collectLabels(request, { relays: ['wss://one.example'], labelers: [], targets: [target(0)], previous, limit: 80 });
  assert.deepEqual(empty, { labels: [], complete: 0, batches: 0 });
  const none = await collectLabels(request, { relays: ['wss://one.example'], labelers, targets: [], previous, limit: 80 });
  assert.deepEqual(none, { labels: [previous[0]], complete: 0, batches: 0 });
});

const signed = (id, kind, created, d, pubkey = 'p'.repeat(64)) => ({ id, kind, created_at: created, pubkey, tags: d === undefined ? [] : [['d', d]] });

test('addressOf follows the NIP-01 replaceable and addressable kind ranges', () => {
  const pubkey = 'p'.repeat(64);
  assert.equal(addressOf(signed('a', 35129, 1, 'notes')), `35129:${pubkey}:notes`);
  assert.equal(addressOf(signed('b', 32267, 1, 'notes')), `32267:${pubkey}:notes`);
  assert.equal(addressOf(signed('c', 15129, 1)), `15129:${pubkey}`);
  assert.equal(addressOf(signed('d', 0, 1)), `0:${pubkey}`);
  assert.equal(addressOf(signed('e', 5129, 1)), 'e', 'snapshots are independent releases keyed by id');
});

test('mergeEvents keeps saved releases a failed relay held and drops saved revisions something newer supersedes', () => {
  const previous = [
    signed('only-on-failed-relay', 35129, 50, 'kept'),
    signed('old-revision', 35129, 40, 'updated'),
    signed('saved-snapshot', 5129, 30),
    signed('saved-root', 15129, 20),
  ];
  const fresh = [
    signed('new-revision', 35129, 60, 'updated'),
    signed('relay-still-serves-this', 35129, 10, 'updated'),
    signed('saved-root', 15129, 20),
    signed('new-release', 35129, 70, 'new'),
  ];
  const ids = mergeEvents(previous, fresh).map(event => event.id).sort();
  assert.deepEqual(ids, ['new-release', 'new-revision', 'only-on-failed-relay', 'relay-still-serves-this', 'saved-root', 'saved-snapshot'],
    'fresh events stay as served (older revisions included, so reconciliation does not fetch them again); saved events stay only while current');
  assert.ok(!ids.includes('old-revision'), 'a saved revision superseded by a newer one that no relay served any more is dropped');
});

test('mergeEvents with no saved snapshot returns the fresh pass unchanged', () => {
  const fresh = [signed('a', 35129, 2, 'x'), signed('b', 35129, 1, 'x')];
  assert.deepEqual(mergeEvents([], fresh).map(event => event.id), ['a', 'b']);
});

test('newestPerAddress keeps one listing or profile per address, newest first then lowest id', () => {
  const newest = newestPerAddress([signed('z', 0, 5), signed('y', 0, 5), signed('x', 0, 4), signed('l1', 32267, 1, 'app'), signed('l2', 32267, 3, 'app')]);
  assert.deepEqual([...newest.values()].map(event => event.id).sort(), ['l2', 'y']);
});
