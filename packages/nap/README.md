# @napplet/nap

> Every active napplet NAP domain (relay, storage, inc, keys, theme, media, notify, identity, config, resource, cvm, outbox, upload, intent, navigation, ble, webrtc, link, count, lists, serial, fs, common, dm, shell, gamepad, llm, blossom, catalog, torrent, soulseek, rendezvous) as layered subpath exports. The package name remains `@napplet/nap` for compatibility.

NAP proposal status and shipped implementation maturity are separate. All capabilities can change. Inspect `NAP_IMPLEMENTATIONS` from `@napplet/core` and use `selectNapDomains` for local host opt-in policy. See [maturity and opt-in guidance](https://napplet.run/docs/naps/maturity.html).

## Install

```bash
pnpm add @napplet/nap
```

`@napplet/nap` has no root export — consumers MUST import from a domain subpath. See [Subpath Patterns](#subpath-patterns) for the available entry-point shapes per domain.

## Quick Start

```ts
// Barrel — types + shim installer + sdk helper together
import { installOutboxShim, outboxQuery, OutboxQueryMessage } from '@napplet/nap/outbox';
```

```ts
// Granular — types only (zero runtime cost)
import type { IncEventMessage } from '@napplet/nap/inc/types';
```

Runtime code that needs only a domain shim imports the shim subpath directly. Napplet application code should not call shim installers; it consumes the runtime-injected `window.napplet.<domain>` object through `@napplet/sdk` or the domain SDK helpers.

```ts
// Granular — shim installer only (no SDK helpers bundled)
import { installStorageShim } from '@napplet/nap/storage/shim';
```

Napplet authors that want a typed wrapper over `window.napplet` without the installer pull from the SDK subpath:

```ts
// Granular — SDK helpers only (no shim installer bundled)
import { notifySend } from '@napplet/nap/notify/sdk';
```

End-to-end: a napplet queries outbox-aware event data using the SDK helper. The runtime must inject `window.napplet.outbox` before app code runs; the napplet does not construct that object itself.

```ts
// In the napplet (runs inside the sandboxed iframe)
import { outboxQuery, outboxSubscribe } from '@napplet/nap/outbox/sdk';

const { events } = await outboxQuery(
  [{ kinds: [1], limit: 20 }],
  { timeoutMs: 3000 },
);
for (const result of events) console.log('note', result.event);

const sub = outboxSubscribe([{ kinds: [1], limit: 20 }], { timeoutMs: 3000 });
sub.on('event', (result) => console.log('new note', result.event));
sub.close();
```

## CVM registry selectors

The CVM registry helpers accept `{ family }`, `{ schemaHash }`, or both, with the hash taking precedence. For example, use `cvmRegistryHas({ family: 'relatr' })` and `cvmRegistryCall({ schemaHash: tool.schemaHash }, tool.name, args)`. Import `CvmRegistrySelector` from `@napplet/nap/cvm/types`. String-family calls and hash pins in options have been replaced; entries now carry `schemaHashes` and required per-tool hashes, with an optional family label. This package guidance is non-normative; see the living [NAP-CVM proposal](https://github.com/napplet/naps/pull/31) and [CVM migration guide](https://napplet.run/docs/naps/cvm).

## Active Domains

Each domain is an independent subpath. Barrel imports bundle types + shim installer + SDK helpers; granular subpaths isolate each surface.

| Domain | Barrel | Types | Shim | SDK | Purpose |
|--------|--------|-------|------|-----|---------|
| relay | `@napplet/nap/relay` | `@napplet/nap/relay/types` | `@napplet/nap/relay/shim` | `@napplet/nap/relay/sdk` | Low-level Nostr relay proxy for explicit relay-local behavior (subscribe/publish/query) |
| storage | `@napplet/nap/storage` | `@napplet/nap/storage/types` | `@napplet/nap/storage/shim` | `@napplet/nap/storage/sdk` | Scoped key-value storage |
| inc | `@napplet/nap/inc` | `@napplet/nap/inc/types` | `@napplet/nap/inc/shim` | `@napplet/nap/inc/sdk` | Inter-napplet communication (topics and channels) |
| keys | `@napplet/nap/keys` | `@napplet/nap/keys/types` | `@napplet/nap/keys/shim` | `@napplet/nap/keys/sdk` | Keyboard bindings + action registration |
| theme | `@napplet/nap/theme` | `@napplet/nap/theme/types` | — | — | Read-only shell theme access (types-only today) |
| media | `@napplet/nap/media` | `@napplet/nap/media/types` | `@napplet/nap/media/shim` | `@napplet/nap/media/sdk` | Ownership-aware media sessions with context links + playback |
| notify | `@napplet/nap/notify` | `@napplet/nap/notify/types` | `@napplet/nap/notify/shim` | `@napplet/nap/notify/sdk` | Shell-rendered notifications |
| identity | `@napplet/nap/identity` | `@napplet/nap/identity/types` | `@napplet/nap/identity/shim` | `@napplet/nap/identity/sdk` | Read-only user queries (pubkey, metadata) |
| config | `@napplet/nap/config` | `@napplet/nap/config/types` | `@napplet/nap/config/shim` | `@napplet/nap/config/sdk` | Declarative per-napplet config (schema-driven) |
| resource | `@napplet/nap/resource` | `@napplet/nap/resource/types` | `@napplet/nap/resource/shim` | `@napplet/nap/resource/sdk` | Sandboxed byte fetching (https/blossom/nostr/data) via `bytes(url, options?) → Blob` |
| cvm | `@napplet/nap/cvm` | `@napplet/nap/cvm/types` | `@napplet/nap/cvm/shim` | `@napplet/nap/cvm/sdk` | Native ContextVM bridge — MCP-over-Nostr (`discover`/`listTools`/`callTool`/`listResources`/`readResource`/`registry.*`); shell owns transport, registry selection, and tool policy |
| outbox | `@napplet/nap/outbox` | `@napplet/nap/outbox/types` | `@napplet/nap/outbox/shim` | `@napplet/nap/outbox/sdk` | Outbox-aware relay routing — `getEvent`/`query`/`subscribe`/`publish`/`resolveRelays`; shell owns NIP-65 relay discovery, dedup, and fanout |
| blossom | `@napplet/nap/blossom` | `@napplet/nap/blossom/types` | `@napplet/nap/blossom/shim` | `@napplet/nap/blossom/sdk` | Server-directed Blossom blob operations, BUD-03 server lists and local BUD-10 URI helpers |
| upload | `@napplet/nap/upload` | `@napplet/nap/upload/types` | `@napplet/nap/upload/shim` | `@napplet/nap/upload/sdk` | Shell-mediated file/blob upload — `info`/`upload`/`status`/`onStatus` over NIP-96 + Blossom rails; shell signs auth, returns NIP-94 metadata |
| intent | `@napplet/nap/intent` | `@napplet/nap/intent/types` | `@napplet/nap/intent/shim` | `@napplet/nap/intent/sdk` | Archetype intent dispatch — `invoke`/`open`/`available`/`handlers`/`onChanged`; invoke another napplet by role, shell resolves the default handler |
| navigation | `@napplet/nap/navigation` | `@napplet/nap/navigation/types` | `@napplet/nap/navigation/shim` | `@napplet/nap/navigation/sdk` | Report committed intent locations and read runtime-owned instance history; requires INTENT |
| ble | `@napplet/nap/ble` | `@napplet/nap/ble/types` | `@napplet/nap/ble/shim` | `@napplet/nap/ble/sdk` | Runtime-mediated Bluetooth LE/GATT sessions — `open`/`services`/`read`/`write`/`subscribe`/`unsubscribe`/`close`/`onEvent`; shell owns chooser UI, permissions, device handles, and lifecycle |
| webrtc | `@napplet/nap/webrtc` | `@napplet/nap/webrtc/types` | `@napplet/nap/webrtc/shim` | `@napplet/nap/webrtc/sdk` | Runtime-mediated WebRTC data sessions — `open`/`send`/`sendBytes`/`close`/`onEvent`; shell owns signaling, SDP, ICE, and peer-connection lifecycle |
| link | `@napplet/nap/link` | `@napplet/nap/link/types` | `@napplet/nap/link/shim` | `@napplet/nap/link/sdk` | Shell-mediated external link opening — `open(url, options?)`; shell owns navigation, policy, prompting, and opener isolation |
| count | `@napplet/nap/count` | `@napplet/nap/count/types` | `@napplet/nap/count/shim` | `@napplet/nap/count/sdk` | Runtime-mediated event counts — `query(filters, options?)`; shell owns relay COUNT support, indexes, aggregation, approximation, and refusal policy |
| lists | `@napplet/nap/lists` | `@napplet/nap/lists/types` | `@napplet/nap/lists/shim` | `@napplet/nap/lists/sdk` | Runtime-mediated NIP-51 list mutations — `supported`/`add`/`remove`; runtime owns lookup, merge, encryption, signing, and publishing |
| common | `@napplet/nap/common` | `@napplet/nap/common/types` | `@napplet/nap/common/shim` | `@napplet/nap/common/sdk` | Common social actions — public NIP-19 helpers, profile lookup returning `RelayEventResult`, follows, follow/unfollow, reactions, and reports; shell owns identity/signing/publishing |
| serial | `@napplet/nap/serial` | `@napplet/nap/serial/types` | `@napplet/nap/serial/shim` | `@napplet/nap/serial/sdk` | Runtime-mediated serial device access — `open`/`write`/`close`/`onEvent`; shell owns permissions, port handles, streams, and lifecycle |
| fs | `@napplet/nap/fs` | `@napplet/nap/fs/types` | `@napplet/nap/fs/shim` | `@napplet/nap/fs/sdk` | Shell-mediated virtual filesystem access — `info`/`pickFile`/`pickFiles`/`pickDirectory`/`pickSaveFile`/`stat`/`list`/`read`/`write`/`mkdir`/`remove`/`move`/`watch`/`unwatch`/`onChanged`; runtime owns host paths, mounts, backing store, policy, and authorization. Byte payloads use standard padded base64 text on the JSON wire |
| llm | `@napplet/nap/llm` | `@napplet/nap/llm/types` | `@napplet/nap/llm/shim` | `@napplet/nap/llm/sdk` | User-selected, runtime-mediated language model inference — `select`/`describe`/`generate`/`cancel`; generations are stateless, may stream ordered `llm.delta` text, and expose `requestId`; shell owns connections, credentials, consent, and provider access |
| soulseek | `@napplet/nap/soulseek` | `@napplet/nap/soulseek/types` | `@napplet/nap/soulseek/shim` | `@napplet/nap/soulseek/sdk` | Runtime-mediated Soulseek discovery and downloads — `info`/`search`/`browse`/`results`/`stop`/`download`/`transfers`/`status`/`pause`/`resume`/`cancel`/`read`/`save`/`release`; shell owns the account, peers, storage, content disclosure, and saving. Byte counts are canonical decimal text |
| rendezvous | `@napplet/nap/rendezvous` | `@napplet/nap/rendezvous/types` | `@napplet/nap/rendezvous/shim` | `@napplet/nap/rendezvous/sdk` | Cross-shell live sessions (off-track proposal) — `info`/`host`/`update`/`list`/`join`/`invite`/`admit`/`send`/`sendBytes`/`close`/`onEvent`; shell owns consent, signaling, discovery, admission, and peer connections |
| dm | `@napplet/nap/dm` | `@napplet/nap/dm/types` | `@napplet/nap/dm/shim` | `@napplet/nap/dm/sdk` | Runtime-mediated direct messages — `status`/`conversations`/`messages`/`send`/`subscribe`/`unsubscribe`/`onMessage`; shell owns signing, encryption, relay routing, storage, and policy |
| catalog | `@napplet/nap/catalog` | `@napplet/nap/catalog/types` | `@napplet/nap/catalog/shim` | `@napplet/nap/catalog/sdk` | Read-only available napplets and current handler selectors |
| torrent | `@napplet/nap/torrent` | `@napplet/nap/torrent/types` | `@napplet/nap/torrent/shim` | `@napplet/nap/torrent/sdk` | Runtime-owned download/seed jobs, verified file reads, metadata export, settings, and job listeners |

### NAP-FS byte transfer

`@napplet/nap/fs` ships the NAP-FS operations plus the runtime-pushed change event, including user-mediated picker operations (`pickFile`, `pickFiles`, `pickDirectory`, and `pickSaveFile`) that return virtual paths only.

`fs.write.data` and `FsReadResult.data` carry file bytes as RFC 4648 standard padded base64 text in the JSON wire envelope. `FsLimits.maxReadBytes`, `FsLimits.maxWriteBytes`, byte range options, and read/write result counts refer to decoded bytes.

### Deprecated IFC Compatibility

NAP-IFC was renamed to NAP-INC because the surface is inter-napplet communication, not generic inter-frame communication. New code must use `@napplet/nap/inc`, `window.napplet.inc`, the `inc.*` wire messages, and the `Inc*` TypeScript names.

The old `@napplet/nap/ifc`, `@napplet/nap/ifc/types`, `@napplet/nap/ifc/shim`, and `@napplet/nap/ifc/sdk` subpaths remain as deprecated thin wrappers. They re-export the INC implementation and aliases only; they do not define a separate `ifc` domain or `ifc.*` wire protocol.

### Intent and INC

NAP-INTENT routes to an archetype role. `invoke(uri, options?)` accepts an authoritative convention URI; `open(uri, options?)` supplies the common action-`"open"` form. The runtime selects an installed handler.

```ts
import { intentOpen } from '@napplet/nap/intent';

const result = await intentOpen('napplet:profile/open', { payload: { pubkey: 'abc123' }, behavior: { reuse: false } });
if (!result.ok) throw new Error(result.error);
```

Intent calls derive archetype and action from the URI. An `ok: true` result means the runtime accepted delivery responsibility and includes the normalized identity and handler catalog identifier; an `ok: false` result includes `error`. Targets receive runtime-attested `IntentDelivery` values through `onDelivery`, including deliveries retained before registration. `sender` is the runtime-attested source catalog identifier. A shell replay to a selected instance is an ordinary delivery whose `sender` is the target's own catalog identifier. Deliveries carry no `id`. This follows the [NAP-INTENT selected-instance delivery draft](https://github.com/napplet/naps/pull/128). Behavior hints are `focus` and `reuse`. This non-normative guidance defers to the living [NAP-INTENT](https://github.com/napplet/naps/blob/master/naps/NAP-INTENT.md).

NAP-INC topics use the same opaque-string boundary. Use the current advisory open names such as `napplet:note/open`, `napplet:profile/open`, and `napplet:dm/open` when they fit the receiving napplet's documented local choice.

### NAP-INC convention URI emission

This non-normative package guide follows the living [NAP-INC document](https://github.com/napplet/naps/blob/master/naps/NAP-INC.md). `emit(topic, payload?)` accepts a stable topic and optional opaque payload. It also accepts a queried `napplet:<archetype>/<intent>` convention URI as developer-facing shorthand:

```ts
import { emit, on } from '@napplet/nap/inc';

emit('napplet:profile/open?pubkey=abc123');
// -> { type: 'inc.emit', topic: 'napplet:profile/open', payload: { pubkey: 'abc123' } }

on('napplet:profile/open', (event) => {
  console.log(event.sender, event.payload);
});
```

The runtime preprocesses that query before routing: it percent-decodes shallow text pairs (`+` remains a literal plus) and emits the queryless stable topic. Fragments, malformed percent encoding, repeated decoded names, and a query with an explicit payload throw synchronously before emission. Use a queryless topic with the explicit payload argument for structured or non-text data.

This rule applies to the adopted URI input boundaries only: outbound NAP-INC `emit` and NAP-INTENT `invoke`/`open`. Manifest conventions remain queryless, and subscriptions and shell delivery keep exact complete-string routing with no query, wildcard, prefix, or canonicalization matching.

## Subpath Patterns

Each domain exposes up to three patterns (four including the barrel). Pick the shape that matches what your code actually needs:

- **Barrel** (`@napplet/nap/<domain>`): re-exports types + shim installer + SDK helpers together. Most ergonomic for consumers that want everything a domain offers.
- **Types-only** (`@napplet/nap/<domain>/types`): pure TypeScript types, zero runtime code. Ideal for shells writing typed message handlers without shipping the shim installer.
- **Shim** (`@napplet/nap/<domain>/shim`): installer + message handlers. For shell/host code mounting a NAP into the napplet window.
- **SDK** (`@napplet/nap/<domain>/sdk`): named-function helpers (e.g., `relaySubscribe`, `storageGet`). For napplet consumer code that wants a typed wrapper over `window.napplet`.

## Tree-Shaking Contract

- `@napplet/nap` publishes with `sideEffects: false`
- Every subpath in the `exports` map is a discrete entry point; a bundler importing only `@napplet/nap/relay/types` produces zero bytes from unrelated domains
- Verified end-to-end in Phase 121 with a minimal-consumer smoke test

The `exports` map in `package.json` declares the available entry points:

- Domain barrels (`@napplet/nap/<domain>`)
- Granular types entries (`@napplet/nap/<domain>/types`)
- Granular shim entries (`@napplet/nap/<domain>/shim`)
- Granular SDK entries (`@napplet/nap/<domain>/sdk`)
- 1 deprecated compatibility wrapper (`ifc`) with matching `types`, `shim`, and `sdk` entries

Each entry maps to its own pre-built `.js` + `.d.ts` pair under `dist/<domain>/<surface>.{js,d.ts}`. No root `.` key exists, and there is no top-level `main`/`module`/`types` field — attempting `import '@napplet/nap'` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` by design.

## Compatibility Subpaths

`ifc` is a deprecated compatibility wrapper for `inc`. It remains exported so older consumers keep working, but new napplet capability checks should use the active NAP domains.

## Resource NAP (v0.28.0)

The `resource` domain ships in v0.28.0 alongside the milestone of browser-enforced resource isolation. It defines scheme-pluggable byte-fetching primitives:

```ts
import { info, bytes, bytesMany, bytesAsObjectURL } from '@napplet/nap/resource/sdk';

// Advisory schemes and coarse policy limits. Not required before fetching.
const resourceInfo = await info();

// Fetch any URL the shell accepts under its policy. URL space is scheme-pluggable.
const blob: Blob = await bytes('blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin?xs=cdn.hzrd149.com');

// Fetch many URLs in one envelope. Items preserve input order and length.
const items = await bytesMany([
  'https://example.com/avatar.png',
  'blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin?xs=cdn.hzrd149.com',
]);

// Synchronous handle for <img src> use; revoke when done.
const handle = bytesAsObjectURL('blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin');
imgEl.src = handle.url;
// later
handle.revoke();
```

Canonical schemes are defined in the spec:

- `data:` — RFC 2397, decoded by the runtime under the same size cap, MIME sniffing, and SVG rasterization as other schemes
- `https:` — shell-side network fetch under the default resource policy (private-IP block list at DNS time, MIME byte-sniffing, size cap, timeout, rate limit, redirect cap)
- `blossom:<sha256>.<ext>` — [BUD-10](https://github.com/hzrd149/blossom/blob/master/buds/10.md) Blossom URI → bytes; shell verifies hash before delivery
- `htree:` / `hashtree:` — Hashtree reference (a bare `nhash` is an accepted alias); shell verifies every Hashtree hash before delivery
- `nostr:<bech32>` — single-hop NIP-19 resolution against the shell's relay pool

Errors arrive as one of 8 typed codes: `not-found`, `blocked-by-policy`, `timeout`, `too-large`, `unsupported-scheme`, `decode-failed`, `network-error`, `quota-exceeded`.

See [NAP-RESOURCE](https://github.com/napplet/naps) for the normative spec, the default shell resource policy, and the SVG rasterization MUSTs.

## Identity NAP

The `identity` domain is read-only. It exposes the shell-user pubkey and public identity data, but it does not sign, encrypt, or decrypt. Startup code should take one snapshot with `getPublicKey()` and then subscribe to shell-pushed `identity.changed` updates instead of polling while a signer connects.

```ts
const pubkey = await window.napplet.identity.getPublicKey(); // "" when signed out

const sub = window.napplet.identity.onChanged((nextPubkey) => {
  if (nextPubkey === '') {
    // signed out or signer disconnected
    return;
  }
  // identity-dependent work can refresh here
});
```

The wire surface includes `identity.changed` as a shell-to-napplet push message with `{ pubkey }` and no correlation `id`. The public key shape matches `identity.getPublicKey.result`: a hex pubkey when connected, or `""` when no user/signer is connected.

See the [NAP-IDENTITY](https://github.com/napplet/naps/pull/12) draft spec for the current read-only contract.

## Package Surface

`@napplet/nap` is the compatibility package for every NAP domain. Import each domain through the package subpath:

```ts
import { mediaCreateSession } from '@napplet/nap/media/sdk';
import type { MediaNapMessage } from '@napplet/nap/media/types';
```

Domain barrels are also available at `@napplet/nap/relay`, `@napplet/nap/storage`, `@napplet/nap/inc`, `@napplet/nap/keys`, `@napplet/nap/theme`, `@napplet/nap/media`, `@napplet/nap/notify`, `@napplet/nap/identity`, `@napplet/nap/config`, `@napplet/nap/resource`, `@napplet/nap/cvm`, `@napplet/nap/outbox`, `@napplet/nap/upload`, `@napplet/nap/intent`, `@napplet/nap/ble`, `@napplet/nap/webrtc`, `@napplet/nap/link`, `@napplet/nap/count`, `@napplet/nap/lists`, `@napplet/nap/common`, `@napplet/nap/serial`, `@napplet/nap/fs`, `@napplet/nap/dm`, `@napplet/nap/shell`, `@napplet/nap/gamepad`, `@napplet/nap/llm`, `@napplet/nap/catalog`, `@napplet/nap/soulseek`, and `@napplet/nap/rendezvous`.

## Optional Peer Dependency

`@napplet/nap` declares `json-schema-to-ts@^3.1.1` as an **optional** peer dependency (via `peerDependenciesMeta.json-schema-to-ts.optional: true`). Install it in your napplet if you want `FromSchema<typeof schema>` type inference for your `config.subscribe` callback — the `values` parameter is then inferred directly from your schema (enums, required fields, defaults all flow through). Authors who skip it pay no install cost and `config.subscribe` still works with the default `Record<string, unknown>` typing.

```ts
// With json-schema-to-ts installed — values is fully typed
import { configSubscribe } from '@napplet/nap/config/sdk';
import type { FromSchema } from 'json-schema-to-ts';

const schema = {
  type: 'object',
  properties: {
    relayUrl: { type: 'string', format: 'uri' },
    maxResults: { type: 'integer', minimum: 1, default: 20 },
  },
  required: ['relayUrl'],
} as const;

configSubscribe<FromSchema<typeof schema>>((values) => {
  // values.relayUrl: string
  // values.maxResults: number | undefined
});
```

## Protocol Reference

- [NIP-5D](https://github.com/nostr-protocol/nips/pull/2303) — Napplet-shell protocol specification (JSON envelope and injected domain availability)

## License

MIT

Repository: [github.com/napplet/web](https://github.com/napplet/web)


### Optional shell environment

The runtime may expose `shell` for environment information. `shell.supports(domain)` reads current domain object presence, `shell.services` is empty until environment delivery, and `shell.ready()` / `shell.onReady(handler)` use the retained snapshot. Readiness does not gate other domain calls. See the living [NAP-SHELL](https://github.com/napplet/naps/blob/master/naps/NAP-SHELL.md).

### Intent delivery and recommendations

```ts
import { intent } from '@napplet/sdk';

intent.onDelivery(({ sender, convention, payload }) => {
  console.log(sender, convention, payload);
});
await intent.invoke('napplet:profile/open?pubkey=abc123');
```

The runtime binding retains deliveries until a listener registers. Discovery candidates expose opaque catalog `id` values and `contracts` with parameter names. INC peers instead use identifiers for running authenticated endpoints. A NAP-INTENT URI may append a bare `#naddr1…` recommendation; the binding sends its coordinate and relay hints as `handlerHint`, outside convention identity and payload. An applicable user default takes precedence. INC URI operations reject fragments. See the living [NAP-INTENT](https://github.com/napplet/naps/blob/master/naps/NAP-INTENT.md) and [web projection](https://github.com/napplet/naps/blob/master/projections/web.md).

### Controller snapshots

This non-normative guidance defers to [NAP-GAMEPAD](https://github.com/napplet/naps/pull/108). When the runtime exposes `window.napplet.gamepad`, the SDK provides cached `getGamepads()`, read-only `available` and `focused`, and `onChange(handler)` with an independently closable listener. Keep keyboard or pointer controls available when the domain or native controllers are unavailable. Ignore gameplay edges while unfocused, and reset the button baseline on regained focus. Preserve null slots and route controllers by their `index`.

```ts
import { gamepad } from '@napplet/sdk/gamepad';

if (window.napplet?.gamepad) {
  const subscription = gamepad.onChange(state => {
    if (!state.available || !state.focused) return;
    for (const pad of state.pads) {
      if (pad) console.log(pad.index, pad.axes);
    }
  });
  // Call subscription.close() when the owning view is disposed, not right away.
}
```

Declare `gamepad` as optional (`O`) when other controls fulfill the core task. Use a hard requirement (`R`) only when the core task needs controller input. The runtime owns controller access and focus isolation; app code does not call native `navigator.getGamepads()` or open raw HID devices. Haptics and remapping are outside this proposal.
### Navigation helpers

`@napplet/nap/navigation` and `@napplet/nap/navigation/sdk` export `navigationReport` and `navigationGet`, with `report` and `get` aliases. They call the injected domain; application code does not install its own binding. Runtime authors use `installNavigationShim` and `handleNavigationMessage` from `@napplet/nap/navigation/shim`. Wire types are available from `@napplet/nap/navigation/types`.

```ts
import { report, get } from '@napplet/nap/navigation/sdk';

if (window.napplet?.navigation && window.napplet?.intent) {
  const result = await report({ revision: 1, location: null });
  if (!result.ok) console.error(result.error.code);
  const latest = await get();
  console.log(latest.view.status);
}
```

This non-normative example follows the [NAP-NAVIGATION draft](https://github.com/napplet/naps/pull/126) and [NAP-INTENT delivery draft](https://github.com/napplet/naps/pull/128). Use a fresh increasing revision for each new committed-state report, including recovery after rejection. Reuse a revision only to retry identical report content. Read the [navigation guide](../../apps/docs/naps/navigation.md) before connecting a router.

### Language model inference

`@napplet/nap/llm` provides the barrel, `types`, `shim`, and `sdk` subpaths for the four NAP-LLM operations. SDK helpers use the `llm` prefix (`llmSelect`, `llmDescribe`, `llmGenerate`, `llmCancel`); `isLlmFailure` recognizes rejections that carry a specification error code, and `LLM_ERROR_CODES` lists the known codes; `llmText` concatenates a generation's text parts and `llmToolCalls` returns tool calls only from a `toolUse` result. `generate` exposes the generation's `requestId`, delivers ordered block-lifecycle deltas to an `onDelta` listener, and maps an abort signal to `llm.cancel`; the generation still settles through its own result. Selection does not authorize disclosure, and handles are endpoint-scoped. This non-normative guidance defers to the living [NAP-LLM proposal](https://github.com/napplet/naps/pull/134).

## Blossom blob access

The SDK exposes `blossom` from `@napplet/sdk` and `@napplet/sdk/blossom` for server-directed blob operations, ordered BUD-03 server-list helpers and local BUD-10 URI parsing/formatting. Check `window.napplet?.blossom` before optional use. Binary fields remain `Blob` or `ArrayBuffer`; endpoint failures resolve with `ok: false`, while malformed-envelope errors and transport failures reject. Use `resource` for generic retrieval and `upload` when the runtime should choose storage. See the non-normative [BLOSSOM guide](https://napplet.run/docs/naps/blossom.html) and living [NAP-BLOSSOM proposal](https://github.com/napplet/naps/pull/71).

## Catalog discovery

The [NAP-CATALOG draft](https://github.com/napplet/naps/pull/95) is available at `@napplet/nap/catalog`, with `/types`, `/shim`, and `/sdk` layers on npm and JSR. Consumer helpers `catalogGet()` and its `/sdk` alias `get()` read `CatalogSnapshot`; runtime helpers install and route `catalog.get` / `catalog.get.result`. See the [non-normative guide](../../apps/docs/naps/catalog.md).

### Runtime-owned torrent jobs

`@napplet/nap/torrent` provides the barrel, `types`, `shim`, and `sdk` subpaths for all 17 NAP-TORRENT operations. SDK helpers use the `torrent` prefix, such as `torrentAdd`, `torrentRead`, and `torrentUpdate`. `torrentOnState`, `torrentOnProgress`, and `torrentOnError` return independently closable subscriptions. A job acknowledgment does not mean a transfer completed. The runtime owns the engine and selected file bytes; `runtimeFileSetId` is an opaque handle, not a path. This non-normative guidance defers to [NAP-TORRENT](https://github.com/napplet/naps/blob/nap-torrent/naps/NAP-TORRENT.md).

### Runtime-mediated Soulseek

`@napplet/nap/soulseek` provides the barrel, `types`, `shim`, and `sdk` subpaths for all 14 NAP-SOULSEEK operations. SDK helpers use the `soulseek` prefix, such as `soulseekSearch`, `soulseekResults`, and `soulseekRead`; `isSoulseekFailure` recognizes rejections that carry a specification error code, and `SOULSEEK_ERROR_CODES` lists the closed set. Search and browse acknowledgments mean admission, not completion; `download` admits a transfer against a frozen file handle the runtime issued. Handles are endpoint-scoped and never survive a reload. This non-normative guidance defers to the living [NAP-SOULSEEK proposal](https://github.com/napplet/naps/pull/135).

### Cross-shell live sessions

`@napplet/nap/rendezvous` provides the barrel, `types`, `shim`, and `sdk` subpaths for the NAP-RENDEZVOUS operations. SDK helpers use the `rendezvous` prefix, such as `rendezvousHost`, `rendezvousJoin`, and `rendezvousSend`; `isRendezvousFailure` recognizes rejections that carry a proposal `reason`, and `RENDEZVOUS_FAILURE_REASONS` lists the closed set. `send` and `sendBytes` acknowledge local queueing, not delivery; `onEvent` is a local listener only. Session, listing, invite, request, and peer ids are endpoint-scoped. This non-normative guidance defers to the [NAP-RENDEZVOUS proposal](https://github.com/napplet/naps/pull/163). That proposal is not on the NAP track yet, so this surface is provisional and may change or be withdrawn.
