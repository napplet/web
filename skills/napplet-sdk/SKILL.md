---
name: napplet-sdk
description: Reference for calling shell capabilities from napplet code through @napplet/sdk - the current package-implemented NAP domains, OUTBOX-first reads and publishes, the social NAPs (common, lists, count, dm), relay as an explicit escape hatch, scoped storage, read-only identity, resource byte fetching, config, theme, keys, and the optional-domain availability pattern. Load the section you need while implementing; napplet-build owns the project workflow.
---

# @napplet/sdk Reference For Napplet Code

Napplet implementation code is **SDK-first**: import typed wrappers from `@napplet/sdk` for every call. The runtime injects `window.napplet` before module code runs; use `window.napplet?.<domain>` only to decide whether an optional feature renders. Do not hand-build domain clients, envelope dispatchers, or a `window.napplet` object, and do not import `@napplet/shim` in napplet code. Protocol truth: NIP-5D (<https://github.com/nostr-protocol/nips/pull/2303>) and the NAPs track (<https://github.com/napplet/naps>).

## Domains shipped by the current packages

`shell`, `relay`, `identity`, `storage`, `inc`, `theme`, `keys`, `media`, `notify`, `config`, `resource`, `cvm`, `outbox`, `upload`, `intent`, `navigation`, `ble`, `webrtc`, `link`, `count`, `lists`, `serial`, `fs`, `common`, `dm`, `gamepad`, `llm`, `blossom`, `catalog`, `torrent`, `soulseek`, `rendezvous`.

`ifc` is a deprecated INC alias. If a NAP is not in this list, do not implement against it even when a spec PR exists — flag the package/spec gap. `shell` is optional environment information only (see below); there is no `discoverServices()` or `hasService()`, and no domain waits on `shell.ready()`. A missing optional domain simply means "unavailable for this load".

| Need | Domain |
| --- | --- |
| Read/publish Nostr events where relay choice affects correctness | `outbox` |
| Profile lookup, follow/unfollow, reactions, reports, NIP-19 helpers | `common` |
| Safe NIP-51 / NIP-65 list mutations | `lists` |
| Reaction / reply / repost / quote / report / follower counts | `count` |
| Direct messages: send, history, live delivery | `dm` |
| Current shell user pubkey and public snapshots | `identity` (read-only) |
| Persist app state | `storage` |
| External bytes (images, avatars, JSON, WASM side files, media) | `resource` |
| Shell-mediated upload of user files/blobs | `upload` |
| Explicit Blossom servers, blob operations, BUD-03 server lists and BUD-10 URI helpers | `blossom` |
| Open an external URL under shell policy | `link` |
| Discover available napplets and current handler selectors | `catalog` (read-only) |
| Talk to other napplets | `inc`, `intent` (see `napplet-interop`) |
| Report committed views for shell Back/Forward history | `navigation` with `intent` |
| User-configurable settings | `config` |
| Match host colors/fonts | `theme` |
| Shortcuts, forwarded keys, action keybindings | `keys` |
| Playback / now-playing / media commands | `media` |
| Notifications, badges, notification actions | `notify` |
| ContextVM / MCP-style native bridge | `cvm` |
| Bluetooth LE, serial ports, WebRTC signaling, virtual filesystem | `ble`, `serial`, `webrtc`, `fs` |
| Live multi-user sessions with peers on other shells (off-track proposal) | `rendezvous` |
| One explicit relay, relay diagnostics, protocols outside the outbox model | `relay` (escape hatch only) |

## Optional-domain availability

```ts
import { resource } from '@napplet/sdk';

if (window.napplet?.resource) {
  renderAvatar(await resource.bytes(avatarUrl));
} else {
  renderInitials();
}
```

Disable or hide only that enhancement; never turn one missing optional domain into a broken app. Hard requirements go in the manifest `requires` list as bare domain names; do not duplicate that load gate in app code.

## Outbox — reads and publishes (default for social data)

The napplet supplies filters, IDs, templates, and intent; the shell owns NIP-65 relay discovery, fallbacks, dedup, signature validation, signing, and fanout. `outbox.query` is one-shot; `outbox.subscribe` streams until `sub.close()`. Results are `RelayEventResult` records — the raw event is `result.event`.

```ts
import { outbox, identity } from '@napplet/sdk';

const me = await identity.getPublicKey();           // "" when signed out

const { events } = await outbox.query(
  [{ kinds: [1], authors: [me], limit: 20 }],
  { authors: [me], timeoutMs: 3000 },
);
for (const r of events) renderNote(r.event, r.sidecar?.relayHints);

const sub = outbox.subscribe([{ kinds: [1], authors: [me], limit: 20 }], { authors: [me], timeoutMs: 3000 });
sub.on('event', (r) => renderNote(r.event, r.sidecar?.relayHints));
sub.on('closed', (reason) => markStreamClosed(reason));
sub.close();                                          // on teardown

const result = await outbox.publish({ kind: 1, content: 'hi', tags: [], created_at: Math.floor(Date.now() / 1000) });
if (!result.ok || !result.event) throw new Error(result.error ?? 'publish failed');

await outbox.publish(template, { toInboxes: [recipientPubkey] });   // directed events
```

Current option fields only: `outbox.getEvent` → `author`, `relays`, `timeoutMs`; `outbox.query` / `outbox.subscribe` → `authors`, `relays`, `limit`, `timeoutMs`; `outbox.publish` → `relays`, `toOutbox` (default true), `toInboxes`. There is no `strategy`, no subscribe `live`, no publish `timeoutMs`, no `outbox.eose`.

## Social NAPs — call the NAP that owns the intent

```ts
import { common, lists, count, dm } from '@napplet/sdk';

const profile = await common.getProfile('npub1...');
await common.react(noteId, '+');
await common.follow('npub1...');
await lists.add({ type: 'mute-list' }, [{ itemType: 'pubkey', value: pubkey }]);
const reactions = await count.query({ kinds: [7], '#e': [noteId] });
const status = await dm.status();
if (status.available) await dm.send({ recipients: [pubkey], content: 'hi' });
```

Consent, read-modify-write merges, encryption, signing, routing, and policy stay in the shell. Do not hand-build kind 3 / 7 / 1984 / 10000 events and publish them yourself.

## Relay — explicit escape hatch

Only for relay-local semantics that outbox / common / lists / count / dm cannot express (a specific group relay, raw diagnostics, a protocol outside the outbox model). The design spec must name the reason.

```ts
import { relay } from '@napplet/sdk';

const sub = relay.subscribe(
  [{ kinds: [9, 10, 11, 12], limit: 50 }],
  (r) => renderGroupEvent(r.event),
  () => markCaughtUp(),
  { relay: 'wss://groups.example.com' },
);
sub.close();
```

`relay.publish` is never the default social publish path.

## Storage — scoped, async, 512 KB

```ts
import { storage } from '@napplet/sdk';

await storage.setItem('settings', JSON.stringify({ density: 'compact' }));
const raw = await storage.getItem('settings');      // string | null
await storage.removeItem('settings');
const keys = await storage.keys();                  // string[]
```

`storage.instance.*` is the same surface scoped to this placement (per NAP-STORAGE). `localStorage` / `sessionStorage` / IndexedDB / cookies are unavailable in the sandbox — never reference them.

## Identity — read-only

```ts
import { identity } from '@napplet/sdk';

const me = await identity.getPublicKey();            // hex, or "" when signed out
const sub = identity.onChanged((pubkey) => (pubkey ? loadProfile(pubkey) : showSignedOut()));
sub.close();
```

Also: `getProfile()`, `getFollows()`, `getList(type)`, `getRelays()`, `getMutes()`, `getBlocked()`, `getBadges()`, `getZaps()`. No sign / encrypt / decrypt; `window.nostr` does not exist. Subscribe, do not poll.

## Resource — every external byte

```ts
import { resource } from '@napplet/sdk';

const blob = await resource.bytes('https://example.com/avatar.png');
img.src = URL.createObjectURL(blob);                 // revokeObjectURL when done

const handle = resource.bytesAsObjectURL('blossom:<sha256>.<ext>');
img.src = handle.url;                                // resolves once fetched
handle.revoke();
```

Schemes: `data:` (runtime-decoded under policy), `https:` (shell network under policy), `blossom:<sha256>.<ext>` ([BUD-10](https://github.com/hzrd149/blossom/blob/master/buds/10.md), hash-verified), `htree:` / `hashtree:` (Hashtree-verified), `nostr:<bech32>` (single-hop NIP-19). Cancel with `bytes(url, { signal })`. Rejections carry a `code` — branch on it, not the message: `not-found`, `blocked-by-policy`, `timeout`, `too-large`, `unsupported-scheme`, `decode-failed`, `network-error`, `quota-exceeded`. The shell byte-sniffs the MIME; never trust upstream `Content-Type`. SVG is rasterized before delivery. `resource.bytesMany` batches.

## Config and theme

```ts
import { config, themeGet, themeOnChanged } from '@napplet/sdk';

if (window.napplet?.config) {
  await config.registerSchema({ type: 'object', properties: { accent: { type: 'string', default: 'blue' } } });
  apply(await config.get());
  const cfgSub = config.subscribe(apply);
  // config.openSettings() opens the shell's settings UI for this napplet
}

if (window.napplet?.theme) {
  themeGet().then(applyTheme);
  themeOnChanged(applyTheme);
}
```

`Theme.colors` = `{ background, text, primary }` plus optional `fonts` / `background` / `title`. Whole-surface application rules live in `napplet-ui`. NAP-CONFIG defines runtime `registerSchema` only; there is no manifest or HTML-meta encoding for build-time schemas — recheck the living [NAP-CONFIG proposal](https://github.com/napplet/naps/pull/14) before adding settings.

## Keys — keyboard actions through the shell

For maximum compatibility, register every keyboard-bound action through NAP-KEYS, including app-local shortcuts and game controls such as jump or pause. Use `keys.register` with a stable action ID, a human-readable label, and an optional `defaultKey` hint; connect the action callback and close the binding on teardown. The shell chooses the actual keymap, so a suggested default is not a guaranteed assignment. Ordinary text input does not need action registration. This is non-normative authoring guidance; the living [NAP-KEYS proposal](https://github.com/napplet/naps/pull/9) defines registration and binding behavior.

```ts
import { keys } from '@napplet/sdk';

if (window.napplet?.keys) {
  const binding = await keys.register(
    { id: 'note.save', label: 'Save note', defaultKey: 'Ctrl+S' },
    () => saveCurrentNote(),
  );
  binding.close();                                   // on teardown
}
```

Stable action IDs (`feature.action`) let shells remember bindings. Do not hand-roll global key capture as the integration path, and do not put `keys` in `requires` when buttons or menus keep the napplet usable without shell key reservation.

## Other implemented domains

| Domain | Use when |
| --- | --- |
| `upload` | Shell-mediated file/blob upload |
| `link` | Ask the shell to open an external URL |
| `media` | The napplet owns playback / now-playing or handles media commands |
| `notify` | Shell-rendered notifications, badges, actions |
| `cvm` | Shell-mediated ContextVM / MCP bridge |
| `ble`, `serial` | Bluetooth LE / serial access under shell policy |
| `fs` | Virtual filesystem: selection, metadata, byte reads/writes, directories, change watching |
| `webrtc` | Shell-mediated WebRTC signaling / session setup |
| `rendezvous` | Cross-shell live sessions: host, discover, join, admit, and message peers (provisional; proposal is off-track) |

Use the exact method names exported by the installed `@napplet/sdk` version (`node_modules/@napplet/sdk/dist/index.d.ts` is the source of truth for signatures); do not guess parameters from these examples.

## Pitfalls

- `publish()` / `query()` are async; `await` them and check structured results (`ok`, `error`).
- Direct `window.napplet.<domain>.method()` calls when the SDK exports that domain — wrong default.
- `fetch`, `XMLHttpRequest`, `WebSocket`, `<img src="https://…">`, `localStorage`, `window.nostr` — none exist for a napplet; route through `resource`, `storage`, `outbox`.
- There is no `nappletState` / `nappStorage` import — storage is `storage.*`.

## Optional shell environment

`shell` exposes optional environment information through `supports`, `services`, `ready`, and `onReady`. Check injected domain presence for availability; other domains remain usable without waiting for the environment. See [NAP-SHELL](https://github.com/napplet/naps/blob/master/naps/NAP-SHELL.md).

Theme updates reach napplets with the exposed `theme` domain, independently of manifest requirement declarations. User identity changes report the connected signer, including an empty string at sign-out; they do not alter napplet identity. Profile picture/banner bytes use optional `resource` when exposed; otherwise show local placeholder artwork. Theme media URLs do not grant network access, so colors and local fonts provide the fallback. See [NAP-THEME](https://github.com/napplet/naps/blob/master/naps/NAP-THEME.md) and [NAP-IDENTITY](https://github.com/napplet/naps/blob/master/naps/NAP-IDENTITY.md).

## Optional controller input

This non-normative guidance defers to the living [NAP-GAMEPAD proposal](https://github.com/napplet/naps/pull/108). Check injected `gamepad` presence and call the SDK namespace from `@napplet/sdk/gamepad`. Its cached API exposes `getGamepads()`, `available`, `focused`, and `onChange(handler)`; close listeners on disposal. Keep keyboard or pointer fallbacks, ignore gameplay edges while unfocused, reset held-button baselines on regained focus, preserve null slots, and route controllers by `index`. Use an optional manifest domain when the core task remains usable without controllers. Native controller access belongs to the runtime. Do not add haptics, raw HID access, a correlation id, or a prerequisite SHELL readiness exchange. Reference-mock conformance reports unavailable controllers; verify live focus isolation in a GAMEPAD-capable runtime.
### Language model inference

This non-normative guide follows the living [NAP-LLM proposal](https://github.com/napplet/naps/pull/134). Import `llm` from `@napplet/sdk` or `@napplet/sdk/llm`; root exports include prefixed helpers such as `llmSelect` and `llmGenerate`. The dedicated subpath also provides bare aliases such as `select` and `generate`.

The API exposes `select`, `describe`, `generate`, and `cancel`. `generate` returns a pending promise that exposes `requestId`; pass `onDelta` for ordered provisional `start` / `delta` / `end` block events and `signal` to map an abort to `llm.cancel`, and replace provisional output with the terminal `content` parts. `llmText(generation)` concatenates the text parts; `llmToolCalls(generation)` returns tool calls only from a `finish: "toolUse"` result. Each method resolves with the proposal's result record; a runtime `Error` record rejects with an `Error` carrying the specification `code`, recognizable with `isLlmFailure(error)`, while the binding's own transport timeout rejects without a `code`.

```ts
import { llm, isLlmFailure, llmText } from '@napplet/sdk/llm';

if (window.napplet?.llm) {
  try {
    const model = await llm.select({ json: true });
    const generation = await llm.generate({
      handle: model.handle,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Return a JSON object with a greeting.' }] }],
      format: 'json',
    });
    if (generation.finish === 'stop') render(JSON.parse(llmText(generation)));
  } catch (error) {
    if (isLlmFailure(error)) console.warn(error.code, error.message);
    else throw error;
  }
}
```

Selection does not authorize disclosure: the runtime obtains consent before each generation and may answer `user-cancelled`. Only `finish: "stop"` is complete output. Tool calls are requests the napplet validates and executes itself, if at all, through separately authorized capabilities; the runtime never executes them, and tool results re-enter the conversation as untrusted input. Handles are endpoint-scoped and expire when the connection, account, or endpoint changes. The runtime owns connections, credentials, consent, and provider access; model output is untrusted data.

## Navigation history

This non-normative guidance targets the [NAP-NAVIGATION draft](https://github.com/napplet/naps/pull/126) and [NAP-INTENT delivery draft](https://github.com/napplet/naps/pull/128). Import `navigation` from `@napplet/sdk/navigation` (or the SDK root). Guard both `window.napplet?.navigation` and `window.napplet?.intent`; declare both domains as optional when history is an enhancement. `navigation.report(report)` reports the initial and each subsequent committed view; `navigation.get()` returns the runtime's retained view. Reports contain a monotonically increasing positive `revision` and `location` (an advertised queryless convention plus a JSON payload map using advertised parameter names, or `null`). Serialize transitions and reports; a history revisit arrives as an ordinary intent delivery, so report the location it actually commits. Inspect `result.ok` and `result.error.code`; recovery uses a newer report of actual state. Only an identical retry reuses a revision. History lists, indices, visit IDs, listeners, and traversal outcomes are not caller controls. Native routing APIs do not report history automatically. See `napplet-interop` for intent delivery.

## Blossom

This non-normative guidance defers to the living [NAP-BLOSSOM proposal](https://github.com/napplet/naps/pull/71). Import `blossom` from `@napplet/sdk/blossom`; check `window.napplet?.blossom` for optional features. Use it for explicit server-directed blob operations and ordered BUD-03 server-list helpers. `parseUri` and `formatUri` are local BUD-10 helpers. Keep generic fetching on `resource` and runtime-selected uploads on `upload`. Pass `Blob` or `ArrayBuffer` unchanged; handle typed `ok: false` results separately from rejected promises. The runtime owns auth tokens, signing, integrity verification and network policy. Reference conformance returns typed unavailable results without network access.

## Catalog discovery

Non-normative package guidance for the [NAP-CATALOG draft](https://github.com/napplet/naps/pull/95): feature-gate `window.napplet?.catalog`, then call `catalog.get()` from `@napplet/sdk` or `@napplet/sdk/catalog`. The snapshot contains available napplets and current handler selectors, not running-instance state. Treat titles and descriptions as text. Preserve each opaque `id` unchanged; never derive it from `dTag`. A user-authorized intent invocation can use that selector when `intent` is also exposed. Discovery grants no launch permission, does not change preferences, and works without intent. Parameter metadata contains names only; validate actual payloads against the convention.

### Torrent transfers and content

This non-normative guide follows the living [NAP-TORRENT proposal](https://github.com/napplet/naps/blob/nap-torrent/naps/NAP-TORRENT.md). Import `torrent` from `@napplet/sdk` or `@napplet/sdk/torrent`; root exports include prefixed helpers such as `torrentAdd` and `torrentRead`. The dedicated subpath also provides bare aliases such as `add` and `read`.

The API exposes `capabilities`, `pickFiles`, `add`, `status`, `jobs`, `files`, `selectFiles`, `pause`, `resume`, `remove`, `metadata`, `read`, `exportMetainfo`, `saveFile`, `openFile`, `cancel`, and `update`. Listen with `onState`, `onProgress`, and `onError`; close subscriptions when their owning view is disposed. Typed `ok: false` refusals resolve as results; top-level errors and request timeouts reject.

```ts
import { torrent } from '@napplet/sdk/torrent';

if (window.napplet?.torrent) {
  const ack = await torrent.add({
    source: {
      sourceType: 'infohash',
      hashes: { v1: '0123456789abcdef0123456789abcdef01234567' },
    },
    options: { mode: 'download', startPaused: true },
  });
  if (!ack.ok) console.error(ack.error, ack.reason);
  else console.log(await torrent.status(ack.jobId));
}
```

`add` acknowledges job creation, not completion. The runtime owns the engine, consent, storage, and network policy. A file-picker grant authorizes seeding only; reading, saving, or opening that data needs separate authorization. Discovery, Nostr event conversion, publishing, and comments belong to other capabilities or napplet libraries, outside `torrent`.

### Soulseek discovery and downloads

This non-normative guide follows the living [NAP-SOULSEEK proposal](https://github.com/napplet/naps/pull/135). Import `soulseek` from `@napplet/sdk` or `@napplet/sdk/soulseek`; root exports include prefixed helpers such as `soulseekSearch` and `soulseekRead`. The dedicated subpath also provides bare aliases such as `search` and `read`.

The API exposes `info`, `search`, `browse`, `results`, `stop`, `download`, `transfers`, `status`, `pause`, `resume`, `cancel`, `read`, `save`, and `release`. There are no listeners or pushes: poll `results`, `status`, and `transfers` no faster than `info().pollIntervalMs`. Each method resolves with the proposal's result record; a runtime `Failure` rejects with an `Error` carrying the specification `code`, recognizable with `isSoulseekFailure(error)`, while the binding's own transport timeout rejects without a `code`.

```ts
import { soulseek, isSoulseekFailure } from '@napplet/sdk/soulseek';

if (window.napplet?.soulseek) {
  const info = await soulseek.info();
  if (info.state === 'online') {
    const query = await soulseek.search({ text: 'field recording' });
    const page = await soulseek.results(query.queryId, 0, info.maxPageSize);
    try {
      const transfer = await soulseek.download(page.files[0].fileId);
      console.log(transfer.state, transfer.received);
    } catch (error) {
      if (isSoulseekFailure(error)) console.warn(error.code, error.message);
      else throw error;
    }
  }
}
```

Queries are admitted as `collecting` and settle on later polls; `download` acknowledges admission, not completion. File sizes, received counts, and read offsets are canonical decimal text, never numbers. Handles are endpoint-scoped and never survive a reload. The runtime owns the account, peer networking, storage, content disclosure (`read` needs a separate grant), and saving; peer names and paths are untrusted text.

### Rendezvous live sessions

This non-normative guide follows the [NAP-RENDEZVOUS proposal](https://github.com/napplet/naps/pull/163) at revision `9feb17a`. That proposal is not on the NAP track yet, so this surface is provisional and may change or be withdrawn. Import `rendezvous` from `@napplet/sdk` or `@napplet/sdk/rendezvous`; root exports include prefixed helpers such as `rendezvousHost` and `rendezvousSend`. The dedicated subpath also provides bare aliases such as `host` and `send`.

The API exposes `info`, `host`, `update`, `list`, `join`, `invite`, `admit`, `send`, `sendBytes`, `close`, and `onEvent`. `onEvent` is a local listener for runtime-pushed `rendezvous.event` messages and sends nothing on the wire. Each request resolves with the proposal's flat success fields; an error result rejects with a `RendezvousError` carrying the proposal's `reason`, recognizable with `isRendezvousFailure(error)`, while the binding's own transport timeout rejects without a `reason`.

```ts
import { rendezvous, isRendezvousFailure } from '@napplet/sdk/rendezvous';

if (window.napplet?.rendezvous) {
  rendezvous.onEvent((event) => {
    if (event.type === 'message') applyRemote(event.from, event.payload);
  });
  try {
    const { session } = await rendezvous.host({ protocol: 'whiteboard/1', privacy: 'relayed' });
    await rendezvous.send(session.id, { hello: true });
  } catch (error) {
    if (isRendezvousFailure(error)) console.warn(error.reason, error.message);
    else throw error;
  }
}
```

The shell owns consent, signaling, discovery adverts, invites, NAT traversal, and peer connections; napplets never see keys, SDP, ICE candidates, or raw addresses. `"relayed"` privacy and `"account"` identity fail closed instead of downgrading. `send` resolves on local queueing, not delivery. Listing text and every peer payload are untrusted remote input.
