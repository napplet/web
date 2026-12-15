# @napplet/sdk

> Named TypeScript exports for napplet developers using a bundler. Wraps `window.napplet` at call time.

NAP proposal status and shipped implementation maturity are separate. All capabilities can change. Inspect `NAP_IMPLEMENTATIONS` from `@napplet/core` and use `selectNapDomains` for local host opt-in policy. See [maturity and opt-in guidance](https://napplet.run/docs/naps/maturity.html).

## Getting Started

### Prerequisites

- A NIP-5D runtime injects `window.napplet` before SDK methods are called
- A shell host running a napplet protocol shell implementation

### How It Works

1. Import named exports from `@napplet/sdk` -- `outbox`, `common`, `relay`, `inc`, `storage`, `keys`, `ble`, `count`, `lists`
2. Each SDK method delegates to its injected `window.napplet.*` counterpart at call time
3. If `window.napplet` or a requested domain is unavailable when a method is called, a descriptive error is thrown

### Installation

```bash
npm install @napplet/sdk
```

## Quick Start

```ts
import { outbox, common, inc, storage, keys, media, notify, config, resource, ble, webrtc, link, count, lists } from '@napplet/sdk';

// Read kind 1 notes through outbox-aware routing
const { events } = await outbox.query(
  [{ kinds: [1], limit: 20 }],
  { timeoutMs: 3000 },
);
for (const result of events) console.log('Note:', result.event.content);

// Subscribe to live updates through the same outbox boundary
const sub = outbox.subscribe([{ kinds: [1], limit: 20 }], { timeoutMs: 3000 });
sub.on('event', (result) => console.log('New note:', result.event.content));

// Publish a signed note through the user's outbox/write relays
const published = await outbox.publish({
  kind: 1,
  content: 'Hello from my napplet!',
  tags: [],
  created_at: Math.floor(Date.now() / 1000),
});
if (!published.ok || !published.event) throw new Error(published.error ?? 'publish failed');

// Common social actions keep consent, event construction, signing, and relay routing in the shell
await common.react(published.event.id, '+');

// Inter-napplet messaging. The payload is this application's local choice.
inc.emit('napplet:note/open', { targetId: 'local-note-id' });
const incSub = inc.on('napplet:note/open', (event) => {
  console.log('Local note-open payload:', event.payload);
});

// Scoped storage
await storage.setItem('theme', 'dark');
const theme = await storage.getItem('theme'); // 'dark'

// Register keyboard action
const result = await keys.registerAction({
  id: 'editor.save', label: 'Save', defaultKey: 'Ctrl+S',
});

// Listen for bound key locally
const keySub = keys.onAction('editor.save', () => {
  console.log('Save triggered!');
});

// Create a media session
const { sessionId } = await media.createSession({
  owner: 'napplet',
  metadata: { title: 'My Song', artist: 'The Artist' },
});
media.reportState(sessionId, { status: 'playing', position: 42.5, duration: 240 });

// Send a notification
const { notificationId } = await notify.send({
  title: 'Task complete', body: 'Build succeeded', priority: 'normal',
});
notify.badge(1);

// Read per-napplet config (shell-validated + defaulted)
const values = await config.get();
console.log('Current theme:', values.theme);

// Subscribe to live config updates
const configSub = config.subscribe((v) => {
  applyTheme(v.theme);
});

// Deep-link settings UI
config.openSettings({ section: 'appearance' });

// Fetch external bytes through the runtime's NAP-RESOURCE surface
const avatarBlob = await resource.bytes('blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin?xs=cdn.hzrd149.com');
const resourceItems = await resource.bytesMany([
  'https://example.com/avatar.png',
  'blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin?xs=cdn.hzrd149.com',
]);
const handle = resource.bytesAsObjectURL('blossom:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.bin');
imgEl.src = handle.url;
// handle.revoke() when done

// Open a shell-mediated WebRTC data session
const { session } = await webrtc.open({ scope: { type: 'direct', pubkey: 'abc123...' } });
await webrtc.send(session.id, { body: 'hello' });
await webrtc.sendBytes(session.id, 'AAEC/w=='); // canonical padded base64; peers get a `bytes` event
// Open a shell-mediated BLE session and inspect exposed services
const { session: bleSession } = await ble.open({ acceptAllDevices: true });
const bleServices = await ble.services(bleSession.id);
// Open an external URL through the shell
await link.open('https://example.com/post/123', { label: 'Read post' });
// Add an item to a supported NIP-51 list through the runtime
await lists.add({ type: 'mute-list' }, [{ itemType: 'pubkey', value: 'abc123...' }]);

// Clean up
sub.close();
incSub.close();
keySub.close();
configSub.close();
```

## API Reference

### `relay`

Low-level relay operations through the shell's relay pool. Mirrors `window.napplet.relay`. Use this for explicit relay-local behavior such as group relays, diagnostics, and protocol tooling. For normal social reads/publishes, prefer `outbox` or a higher-level domain such as `common`, `lists`, `count`, or `dm`.

| Method | Returns | Description |
|--------|---------|-------------|
| `subscribe(filters, onEvent, onEose, options?)` | `Subscription` | Open a live relay subscription through the shell's relay pool; `onEvent` receives `RelayEventResult` |
| `publish(template, options?)` | `Promise<NostrEvent>` | Send event template to the shell for signing and broadcast |
| `publishEncrypted(template, recipient, encryption?)` | `Promise<NostrEvent>` | Send event template for encryption, signing, and broadcast |
| `query(filters)` | `Promise<RelayEventResult[]>` | One-shot query: collect `RelayEventResult` records until EOSE, resolve |

### `outbox`

Outbox-aware relay routing. Mirrors `window.napplet.outbox`. The napplet supplies filters, event ids, templates, and intent; the shell owns NIP-65 relay discovery, fallback, deduplication, signature validation, signing, and publish fanout.

| Method | Returns | Description |
|--------|---------|-------------|
| `getEvent(eventId, options?)` | `Promise<OutboxEventResult>` | Fetch one event through author/relay-aware routing |
| `query(filters, options?)` | `Promise<OutboxResult>` | One-shot outbox-aware query returning `RelayEventResult[]` |
| `subscribe(filters, options?)` | `OutboxSubscription` | Live outbox-aware stream with `on('event')` and `close()` |
| `publish(template, options?)` | `Promise<OutboxPublishResult>` | Shell-sign and fan out through the user's write relays and directed inbox relays |
| `resolveRelays(target)` | `Promise<OutboxRelayPlan>` | Diagnostic/advisory relay plan; prefer query/subscribe/publish for app behavior |

### `common`

Common social actions. Mirrors `window.napplet.common`. Use it for NIP-19 helpers, profile lookup, follows, follow/unfollow, reactions, and reports so the shell owns consent, event construction, signing, publishing, and lookup policy.

### `inc`

Inter-napplet communication between napplets. Mirrors `window.napplet.inc`.

Messages are sent as JSON envelope objects (`{ type: 'inc.emit', topic, payload }`) and received as (`{ type: 'inc.event', topic, payload, sender }`). Topics are opaque strings: a sender and subscriber use the same complete value. The package does not prescribe convention payload schemas, wildcard, prefix, or canonicalization behavior.

| Method | Returns | Description |
|--------|---------|-------------|
| `emit(topic, payload?)` | `void` | Broadcast an INC event to other napplets via the shell |
| `on(topic, callback)` | `{ close(): void }` | Subscribe to one-object `IncEvent` callbacks |
| `channel.open(target)` | `Promise<ChannelHandle>` | Open a symmetric point-to-point channel |
| `channel.onOpened(callback)` | `{ close(): void }` | Receive inbound symmetric channel handles |
| `channel.list()` | `Promise<ChannelInfo[]>` | List active channel snapshots |
| `channel.broadcast(payload?)` | `void` | Broadcast to all open channel peers |

This non-normative SDK reference follows the living [NAP-INC](https://github.com/napplet/naps/blob/master/naps/NAP-INC.md). For outbound INC only, a queried convention URI is runtime shorthand for a stable topic plus a shallow text payload:

```ts
inc.emit('napplet:profile/open?pubkey=abc123');
// -> { type: 'inc.emit', topic: 'napplet:profile/open', payload: { pubkey: 'abc123' } }

inc.on('napplet:profile/open', (event) => {
  console.log(event.sender, event.payload);
});
```

The runtime percent-decodes the query text (`+` remains `+`) before exact topic routing. A fragment, malformed percent encoding, repeated decoded name, or a query paired with an explicit payload throws before emission. Pass structured or non-text data through `emit`'s explicit payload with a queryless topic. This is an INC `emit` input rule; subscriptions and shell routing do not parse queries or perform wildcard, prefix, or normalization matching.

Deprecated IFC compatibility exports are available as migration aliases: `ifc`, `ifcEmit`, `ifcOn`, `IFC_DOMAIN`, `installIfcShim`, and the `Ifc*` message types. They forward to the INC implementation and resolve to the canonical `inc` domain; new code should use `inc`, `incEmit`, `incOn`, `INC_DOMAIN`, `installIncShim`, and `Inc*` names.

### `intent`

Archetype intent dispatch. Mirrors `window.napplet.intent`. Use `invoke(uri, options?)` or `open(uri, options?)`.

```ts
import { intent } from '@napplet/sdk';

const result = await intent.open('napplet:profile/open', { payload: { pubkey: 'abc123' }, behavior: { reuse: false } });
if (!result.ok) throw new Error(result.error);
console.log(`Accepted by ${result.handler}`);
```

Intent calls derive archetype and action from the URI. An `ok: true` result means the runtime accepted delivery responsibility and includes the normalized identity and handler catalog identifier; an `ok: false` result includes `error`. Targets receive runtime-attested `IntentDelivery` values through `onDelivery`, including deliveries retained before registration. `sender` is the runtime-attested source catalog identifier. A shell replay to a selected instance is an ordinary delivery whose `sender` is the target's own catalog identifier. Deliveries carry no `id`. This follows the [NAP-INTENT selected-instance delivery draft](https://github.com/napplet/naps/pull/128). Behavior hints are `focus` and `reuse`. This non-normative guidance defers to the living [NAP-INTENT](https://github.com/napplet/naps/blob/master/naps/NAP-INTENT.md).

### `storage`

Sandboxed key-value storage. Mirrors `window.napplet.storage`. 512 KB quota per napplet.

| Method | Returns | Description |
|--------|---------|-------------|
| `getItem(key)` | `Promise<string \| null>` | Retrieve a stored value |
| `setItem(key, value)` | `Promise<void>` | Store a key-value pair |
| `removeItem(key)` | `Promise<void>` | Remove a stored key |
| `keys()` | `Promise<string[]>` | List all stored keys |
| `instance.getItem/setItem/removeItem/keys` | (same as above) | Per-instance storage scope — same surface, scoped to this napplet instance (sets `scope: "instance"` on the wire). See NAP-STORAGE. |

### `media`

Ownership-aware media sessions. Napplet-owned sessions let your app play media and report state to the shell; shell-owned sessions provide a `source` so the shell fetches, plays, and reports state back.

| Method | Returns | Description |
|--------|---------|-------------|
| `createSession(options)` | `Promise<{ sessionId?, owner?, error? }>` | Create a napplet- or shell-owned media session |
| `updateSession(sessionId, metadata)` | `void` | Update metadata for an existing session |
| `destroySession(sessionId)` | `void` | Request session retirement; the shell answers with `media.session.ended` |
| `reportState(sessionId, state)` | `void` | Report playback state |
| `reportCapabilities(sessionId, actions)` | `void` | Declare supported media actions |
| `sendCommand(sessionId, action, value?, reason?)` | `void` | Request a control action from the current playback owner |
| `onCommand(sessionId, callback)` | `{ close(): void }` | Listen for shell media commands; the callback receives `(action, value?, reason?)` |
| `onState(sessionId, callback)` | `{ close(): void }` | Listen for shell-reported state on shell-owned sessions |
| `onCapabilities(sessionId, callback)` | `{ close(): void }` | Listen for shell-reported capabilities on shell-owned sessions |
| `onControls(sessionId, callback)` | `{ close(): void }` | Listen for the shell's supported control list |
| `onEnded(sessionId, callback)` | `{ close(): void }` | Receive the session's terminal `{ sessionId, reason }` retirement once, even when registered after it arrived |

### `notify`

Shell-rendered notifications. Mirrors `window.napplet.notify`.

| Method | Returns | Description |
|--------|---------|-------------|
| `send(notification)` | `Promise<{ notificationId }>` | Send a notification to the shell |
| `dismiss(notificationId)` | `void` | Dismiss a notification |
| `badge(count)` | `void` | Set badge count (0 to clear) |
| `registerChannel(channel)` | `void` | Register a notification channel |
| `requestPermission(channel?)` | `Promise<{ granted }>` | Request permission to send notifications |
| `onAction(callback)` | `{ close(): void }` | Listen for action button clicks |
| `onClicked(callback)` | `{ close(): void }` | Listen for notification body clicks |
| `onDismissed(callback)` | `{ close(): void }` | Listen for dismissals |
| `onControls(callback)` | `{ close(): void }` | Listen for shell's notification capabilities |

### `config`

Per-napplet declarative configuration (NAP-CONFIG). Mirrors `window.napplet.config`.

| Method | Returns | Description |
|--------|---------|-------------|
| `get()` | `Promise<Record<string, unknown>>` | One-shot snapshot of validated + defaulted config values |
| `subscribe(callback)` | `{ close(): void }` | Live push stream (initial snapshot + updates on change) |
| `openSettings(options?)` | `void` | Open shell's settings UI, optionally deep-linked to `x-napplet-section` |
| `registerSchema(schema, version?)` | `Promise<void>` | Declare the configuration schema. Call it before `get()` or `subscribe()`; NAP-CONFIG has no manifest schema field. |
| `onSchemaError(callback)` | `() => void` | Listen for `config.schemaError` pushes (returns plain teardown fn) |
| `schema` (accessor) | `Record<string, unknown> \| null` | Readonly current schema |

### FromSchema type inference (NAP-CONFIG)

`json-schema-to-ts` is declared as an optional `peerDependency` of `@napplet/nap` (scoped to the `@napplet/nap/config` domain's `FromSchema` typing). Install it in your napplet to get `FromSchema<typeof schema>` typing for your `config.subscribe` callback -- the `values` parameter is inferred directly from your schema (enums, required fields, defaults all flow through). Authors who skip `json-schema-to-ts` pay no install cost and `config.subscribe` still works with the default `Record<string, unknown>` typing.

```ts
import { config } from '@napplet/sdk';
import type { FromSchema } from 'json-schema-to-ts';

const schema = {
  type: 'object',
  properties: {
    theme: { type: 'string', enum: ['light', 'dark'], default: 'dark' },
  },
  required: ['theme'],
} as const;

type MyConfig = FromSchema<typeof schema>;

const sub = config.subscribe((values: MyConfig) => {
  // values.theme is typed 'light' | 'dark'
});
```

Install the peer when you want typed callbacks:

```bash
npm install --save-dev json-schema-to-ts
```

### `resource`

Sandboxed byte fetching (NAP-RESOURCE). Mirrors `window.napplet.resource`; loading and transport requirements remain defined by NIP-5D and NAP-RESOURCE rather than by this package.

| Method | Returns | Description |
|--------|---------|-------------|
| `info()` | `Promise<ResourceInfo>` | Inspect advisory schemes and coarse policy limits. Not required before fetching. |
| `bytes(url, opts?)` | `Promise<Blob>` | Fetch bytes through the shell. `opts.signal` accepts an `AbortSignal`. Blossom discovery hints ride in the BUD-10 URI (`?xs=…`). |
| `bytesMany(urls, opts?)` | `Promise<ResourceBytesItem[]>` | Fetch many URLs through one envelope. Items preserve input order and length. |
| `bytesAsObjectURL(url)` | `{ url: string; revoke: () => void }` | Synchronous handle whose `url` resolves to a blob URL once the fetch completes. |

Canonical schemes: `data:` (runtime-decoded under policy), `https:` (shell-side under policy), `blossom:<sha256>.<ext>` ([BUD-10](https://github.com/hzrd149/blossom/blob/master/buds/10.md), hash-verified), `htree:` / `hashtree:` (Hashtree-verified), `nostr:<bech32>` (single-hop NIP-19). Every URL goes to the runtime; the shim decodes the base64 wire bytes into a `Blob` typed with the sniffed MIME.

Bare helper aliases are also re-exported for consumers that prefer functional imports:

```ts
import { resourceInfo, resourceBytes, resourceBytesMany, resourceBytesAsObjectURL } from '@napplet/sdk';

const info = await resourceInfo();
const blob = await resourceBytes('https://example.com/avatar.png');
const items = await resourceBytesMany(['https://example.com/a.png']);
const handle = resourceBytesAsObjectURL('blossom:<sha256>.png');
```

### `cvm.registry`

Use `cvm.registry.has({ family: 'relatr' })`, `describe({ family: 'relatr' })`, or `call({ schemaHash: tool.schemaHash }, tool.name, args)` to select registry tools. The named `cvmRegistryHas`, `cvmRegistryDescribe`, and `cvmRegistryCall` helpers take the same selector objects. String-family arguments and `options.schemaHash` have been replaced by `CvmRegistrySelector`; returned entries carry `schemaHashes`, required tool hashes, and an optional local family label. See the [CVM guide](https://napplet.run/docs/naps/cvm) for migration examples and the living [NAP-CVM proposal](https://github.com/napplet/naps/pull/31) for the protocol contract.

### `keys`

Keyboard forwarding and action keybindings. Mirrors `window.napplet.keys`.

| Method | Returns | Description |
|--------|---------|-------------|
| `registerAction(action)` | `Promise<{ actionId, binding? }>` | Declare a named action the shell can bind to a key |
| `unregisterAction(actionId)` | `void` | Remove a previously registered action |
| `onAction(actionId, callback)` | `{ close(): void }` | Register a local handler for a bound key (zero-latency, not a wire message) |

### `identity`

Read-only user identity queries (NAP-IDENTITY). Use the exported `identity` object, `window.napplet.identity.*` directly after runtime injection, or the bare-name helpers below.

| Method | Returns | Description |
|--------|---------|-------------|
| `identity.getPublicKey()` | `Promise<string>` | Shell-user pubkey, or `""` when no user/signer is connected |
| `identity.onChanged(handler)` | `{ close(): void }` | Listen for shell-pushed identity changes; handler receives a pubkey or `""` |

Bare helper aliases are also re-exported for consumers that prefer functional imports:

```ts
import { identity, identityGetPublicKey, identityOnChanged } from '@napplet/sdk';

const pubkey = await identity.getPublicKey();
const sub = identityOnChanged((nextPubkey) => {
  console.log(nextPubkey || 'signed out');
});
```

NAP-IDENTITY is strictly read-only. Signing remains delegated through `outbox.publish()` or higher-level action domains (`common`, `lists`, `dm`). Use `relay.publish()` only for explicit low-level relay escape hatches. Identity changes arrive through `identity.changed` rather than polling.

### Runtime-Injected Domains

NIP-5D runtimes inject `window.napplet` before napplet code runs. Available NAP domains are present as properties; unavailable domains are absent. Gate optional behavior with property presence:

```ts
if (window.napplet?.outbox) { /* outbox API is available */ }
if (window.napplet?.relay) { /* low-level relay API is available */ }
if (window.napplet?.identity) { /* identity API is available */ }
if (window.napplet?.inc) { /* inter-napplet channel API is available */ }
```

### Namespace Import

`import * as napplet from '@napplet/sdk'` produces an object structurally identical to `window.napplet`:

```ts
import * as napplet from '@napplet/sdk';

const { events } = await napplet.outbox.query([{ kinds: [1], limit: 20 }]);
napplet.storage.setItem('key', 'value');
napplet.config.subscribe((v) => console.log(v));
```

## Types

All protocol types are re-exported from `@napplet/core` and the NAP packages:

```ts
import type {
  // Protocol types (from @napplet/core)
  NostrEvent,
  NostrFilter,
  Subscription,
  EventTemplate,
  NappletMessage,
  NapDomain,
  // NAP message types (re-exported from NAP packages)
  RelayNapMessage,
  IdentityNapMessage,
  StorageNapMessage,
  IncNapMessage,
  KeysNapMessage,
  BleNapMessage,
  ListsNapMessage,
  Action,
} from '@napplet/sdk';
```

### Core Protocol Types

| Type | Description |
|------|-------------|
| `NostrEvent` | Standard Nostr event object |
| `NostrFilter` | Relay subscription filter |
| `Subscription` | Handle with `close()` method |
| `EventTemplate` | Unsigned event template for shell-mediated publish domains such as `outbox.publish()` |
| `NappletMessage` | Base JSON envelope type for all protocol messages |
| `NapDomain` | String literal union of NAP domain names |

### NAP Message Types

These are discriminated union types covering all messages in each NAP domain. Useful for writing typed message handlers in shell implementations or protocol-aware code.

| Type | NAP Package | Description |
|------|-------------|-------------|
| `RelayNapMessage` | `@napplet/nap/relay` | Discriminated union of all relay domain messages |
| `IdentityNapMessage` | `@napplet/nap/identity` | Discriminated union of all identity domain messages |
| `StorageNapMessage` | `@napplet/nap/storage` | Discriminated union of all storage domain messages |
| `IncNapMessage` | `@napplet/nap/inc` | Discriminated union of all INC domain messages |
| `KeysNapMessage` | `@napplet/nap/keys` | Discriminated union of all keys domain messages |
| `MediaNapMessage` | `@napplet/nap/media` | Discriminated union of all media domain messages |
| `NotifyNapMessage` | `@napplet/nap/notify` | Discriminated union of all notify domain messages |
| `ConfigNapMessage` | `@napplet/nap/config` | Discriminated union of all config domain messages |
| `ResourceNapMessage` | `@napplet/nap/resource` | Discriminated union of all resource domain messages |
| `BleNapMessage` | `@napplet/nap/ble` | Discriminated union of all BLE domain messages |
| `CountNapMessage` | `@napplet/nap/count` | Discriminated union of all count domain messages |
| `ListsNapMessage` | `@napplet/nap/lists` | Discriminated union of all lists domain messages |
| `CommonNapMessage` | `@napplet/nap/common` | Discriminated union of all common domain messages |
| `GamepadNapMessage` | `@napplet/nap/gamepad` | Subscribe, unsubscribe, and state envelopes without correlation ids |
| `LlmNapMessage` | `@napplet/nap/llm` | Four request/result pairs plus the unsolicited `llm.delta`; results carry exactly one of their success field or `error` |
| `TorrentNapMessage` | `@napplet/nap/torrent` | Request, result, and job push envelopes |
| `SoulseekNapMessage` | `@napplet/nap/soulseek` | Fourteen request/result pairs; results carry exactly one of `value` or `error` |
| `RendezvousNapMessage` | `@napplet/nap/rendezvous` | Ten request/result pairs plus the pushed `rendezvous.event`; error results carry `error` and `reason` |
| `SerialNapMessage` | `@napplet/nap/serial` | Discriminated union of all serial domain messages |

Individual message types (e.g., `RelaySubscribeMessage`, `IdentityGetPublicKeyMessage`) are also re-exported from `@napplet/sdk` for fine-grained typing.

## NAP Domain Constants

Each NAP domain has a string constant re-exported from its package:

```ts
import { RELAY_DOMAIN, IDENTITY_DOMAIN, STORAGE_DOMAIN, INC_DOMAIN, THEME_DOMAIN, KEYS_DOMAIN, MEDIA_DOMAIN, NOTIFY_DOMAIN, CONFIG_DOMAIN, RESOURCE_DOMAIN, CVM_DOMAIN, OUTBOX_DOMAIN, UPLOAD_DOMAIN, INTENT_DOMAIN, BLE_DOMAIN, WEBRTC_DOMAIN, LINK_DOMAIN, COUNT_DOMAIN, LISTS_DOMAIN, COMMON_DOMAIN, SERIAL_DOMAIN, DM_DOMAIN, LLM_DOMAIN, BLOSSOM_DOMAIN, CATALOG_DOMAIN, TORRENT_DOMAIN, SOULSEEK_DOMAIN } from '@napplet/sdk';
// Values: 'relay', 'identity', 'storage', 'inc', 'theme', 'keys', 'media', 'notify', 'config', 'resource', 'cvm', 'outbox', 'upload', 'intent', 'ble', 'webrtc', 'link', 'count', 'lists', 'common', 'serial', 'fs', 'dm', 'shell', 'gamepad', 'llm', 'blossom', 'catalog', 'torrent', 'soulseek', 'rendezvous'
```

These constants are re-exported from the individual domain packages. Use property presence for type-safe conditional logic:

```ts
if (window.napplet?.relay) {
  // relay operations are available
}

if (window.napplet?.identity) {
  // identity queries are available
}

if (window.napplet?.config) {
  // NAP-CONFIG is available -- schema registration and subscribe()
}

if (window.napplet?.resource) {
  // resource.bytes(url) is available.
}
```

## Runtime Guard

If `window.napplet` or a requested domain is unavailable when an SDK method is called, a clear error is thrown:

```
Error: window.napplet.relay is unavailable -- runtime did not inject this domain
```

This protects napplets from assuming optional domains are always present.

## SDK vs Shim

| | `@napplet/sdk` | `@napplet/shim` |
|---|---|---|
| **Import style** | `import { relay } from '@napplet/sdk'` | `import { installNappletGlobal } from '@napplet/shim'` |
| **What it does** | Named exports wrapping injected domains | Runtime-side global installer |
| **Dependencies** | `@napplet/core` (types only) | None (types from `@napplet/core`) |
| **Side effects** | None | Yes -- installs globals on a target window |
| **Required** | Optional convenience for napplets | Runtime implementation detail |

**Typical napplet usage:** import the SDK for typed API access:

```ts
import { relay, inc, storage, keys, media, notify } from '@napplet/sdk';
```

If you are writing a vanilla napplet with no build step, use the injected `window.napplet.*` namespace directly -- the SDK is not required.

## Protocol Reference

- [NIP-5D](https://github.com/nostr-protocol/nips/pull/2303) -- Napplet-shell protocol specification
- [@napplet/shim](../shim/) -- Runtime-side injected global installer
- [@napplet/core](../core/) -- Shared protocol types

## License

MIT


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
### `navigation`

Import `navigation` from `@napplet/sdk` or `@napplet/sdk/navigation`. Both expose `report(report)` and `get()` returning `Promise<NavigationResult>`. Named `navigationReport` / `navigationGet` helpers are available from the root and navigation subpath; the subpath also exports `report` / `get` aliases and navigation types.

```ts
import { navigation } from '@napplet/sdk/navigation';

if (window.napplet?.navigation && window.napplet?.intent) {
  const result = await navigation.report({ revision: 1, location: null });
  if (!result.ok) console.error(result.error.code);
}
```

Report an initial and every subsequent committed view; `null` means no eligible advertised invocation represents it. The runtime owns history and Back/Forward requests, delivered through `intent.onDelivery`. Serialize transitions and reports, report the actual committed location after each delivery, and inspect structured rejections before relying on shell history. Missing domains use the SDK's normal unavailable-domain error. This non-normative API guide follows the [NAP-NAVIGATION draft](https://github.com/napplet/naps/pull/126) and [NAP-INTENT delivery draft](https://github.com/napplet/naps/pull/128); see the [router integration guide](../../apps/docs/naps/navigation.md).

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

## Blossom blob access

The SDK exposes `blossom` from `@napplet/sdk` and `@napplet/sdk/blossom` for server-directed blob operations, ordered BUD-03 server-list helpers and local BUD-10 URI parsing/formatting. Check `window.napplet?.blossom` before optional use. Binary fields remain `Blob` or `ArrayBuffer`; endpoint failures resolve with `ok: false`, while malformed-envelope errors and transport failures reject. Use `resource` for generic retrieval and `upload` when the runtime should choose storage. See the non-normative [BLOSSOM guide](https://napplet.run/docs/naps/blossom.html) and living [NAP-BLOSSOM proposal](https://github.com/napplet/naps/pull/71).

## Catalog discovery

Import `catalog` or `catalogGet` from `@napplet/sdk`, or `catalog` / `get` from `@napplet/sdk/catalog`. After checking `window.napplet?.catalog`, call `await catalog.get()` to read a `CatalogSnapshot`. The domain is independent of `intent` and `shell` readiness. Empty snapshots succeed; runtime errors and timeouts reject. Preserve opaque selectors exactly and render metadata as text. This non-normative guidance defers to the [NAP-CATALOG draft](https://github.com/napplet/naps/pull/95); see the [catalog guide](../../apps/docs/naps/catalog.md).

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
