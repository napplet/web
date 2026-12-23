# @napplet/core

> JSON envelope types and NAP dispatch infrastructure for the napplet ecosystem.

## Implementation maturity

NAP implementation maturity and upstream proposal status are separate release-time signals. All capabilities remain subject to change; supported does not mean frozen, and experimental does not waive conformance requirements. Read the [maturity and opt-in guide](https://napplet.run/docs/naps/maturity.html).

Daily upstream checks open a draft review PR when proposal state or observed specification revisions change. Implementation maturity and verification references require a reviewed assessment. See the guide's scheduled upstream checks section for automation setup and release handling.

```ts
import { NAP_IMPLEMENTATIONS, selectNapDomains } from '@napplet/core';

console.log(NAP_IMPLEMENTATIONS.llm.maturity); // exploratory
const selection = selectNapDomains({
  candidates: ['storage', 'llm', 'ble'], // already implemented and authorized by the host
  optIn: ['llm'],
});
// selection.domains: ['storage', 'llm']; selection.excluded explains omissions.
```

Metadata describes the installed package, not a remote shell's protocol revision. Use the selected domains for both runtime injection and host dispatch. Unknown or unclassified candidates remain excluded, including explicit opt-ins. The catalog does not grant permissions or implement missing host support.

## Getting Started

### Package Overview

This package is the single source of truth for all protocol-level definitions in the napplet ecosystem. All other `@napplet/*` packages import their envelope types, dispatch infrastructure, and protocol constants from here.

Zero dependencies. No DOM or browser APIs. Works in any JavaScript runtime.

### Installation

```bash
npm install @napplet/core
```

## Quick Start

```ts
import {
  type NappletMessage, type NapDomain,
  type NapHandler, type NapDispatch,
  NAP_DOMAINS, SHELL_BRIDGE_URI, PROTOCOL_VERSION,
  createDispatch, registerNap, dispatch, getRegisteredDomains,
  ALL_CAPABILITIES, TOPICS,
} from '@napplet/core';
```

## API Reference

### Envelope Types

The JSON envelope wire format is the primary API introduced in NIP-5D v4. All messages between napplet and shell use a `type` field as a discriminant in `domain.action` format.

#### `NappletMessage`

Base interface for all messages exchanged between napplet and shell.

```ts
interface NappletMessage {
  /** Message type discriminant in "domain.action" format */
  type: string;
}
```

Concrete message types extend this interface with domain-specific payload fields:

```ts
// Example concrete message type:
interface RelaySubscribe extends NappletMessage {
  type: 'relay.subscribe';
  id: string;
  subId: string;
  filters: NostrFilter[];
}
```

The `type` field domain prefix (`relay`, `identity`, `storage`, `inc`, `theme`, `keys`, `media`, `notify`, `config`, `resource`, `cvm`, `outbox`, `upload`, `intent`, `navigation`, `ble`, `webrtc`, `link`, `count`, `lists`, `serial`, `fs`, `common`, `dm`, `shell`, `gamepad`, `llm`, `blossom`, `catalog`, `torrent`, `soulseek`, `flow`) routes messages to the correct NAP handler via `dispatch()`.

#### `NapDomain`

String literal union of the NAP capability domains.

```ts
type NapDomain = 'relay' | 'identity' | 'storage' | 'inc' | 'theme' | 'keys' | 'media' | 'notify' | 'config' | 'resource' | 'cvm' | 'outbox' | 'upload' | 'intent' | 'navigation' | 'ble' | 'webrtc' | 'link' | 'count' | 'lists' | 'serial' | 'fs' | 'common' | 'dm' | 'shell' | 'gamepad' | 'llm' | 'blossom' | 'catalog' | 'torrent' | 'soulseek' | 'flow';
```

| Domain    | Scope                                    |
|-----------|------------------------------------------|
| `relay`    | Relay proxy (subscribe, publish, query)   |
| `identity` | Read-only user identity queries           |
| `storage`  | Scoped key-value storage proxy            |
| `inc`     | Inter-napplet communication (dispatch + channel) |
| `theme`   | Theme tokens and appearance settings      |
| `keys`    | Keyboard forwarding and action keybindings|
| `media`   | Ownership-aware media session control     |
| `notify`  | Shell-rendered notifications              |
| `config`  | Per-napplet declarative configuration (JSON Schema-driven) |
| `resource` | Byte-fetching primitive (URL to Blob) |
| `cvm` | Native ContextVM / MCP-over-Nostr bridge |
| `outbox` | Outbox-aware relay routing |
| `upload` | Shell-mediated file/blob upload |
| `intent` | Archetype intent dispatch |
| `navigation` | Runtime-owned history of reported intent locations |
| `ble` | Runtime-mediated Bluetooth LE/GATT sessions |
| `webrtc` | Runtime-mediated WebRTC data sessions |
| `link` | Shell-mediated external link opening |
| `count` | Runtime-mediated event counts |
| `lists` | Runtime-mediated NIP-51 list mutations |
| `serial`  | Runtime-mediated serial device access |
| `common`  | Shell-mediated common social actions |
| `dm`  | Runtime-mediated direct messages |
| `llm` | User-selected, runtime-mediated language model inference |
| `torrent` | Runtime-owned torrent transfers and verified content access |
| `flow` | Shell-driven, offline work on a clock |
| `soulseek` | Runtime-mediated Soulseek discovery and downloads |

#### `NAP_DOMAINS`

Runtime constant array of all NAP domain strings. Useful for iteration and validation.

```ts
const NAP_DOMAINS: readonly NapDomain[] = ['shell', 'relay', 'identity', 'storage', 'inc', 'theme', 'keys', 'media', 'notify', 'config', 'resource', 'cvm', 'outbox', 'upload', 'intent', 'navigation', 'ble', 'webrtc', 'link', 'count', 'lists', 'serial', 'fs', 'common', 'dm', 'gamepad', 'llm', 'blossom', 'catalog', 'torrent', 'soulseek', 'flow'];

for (const domain of NAP_DOMAINS) {
  console.log(`Checking support for: ${domain}`);
}
```

#### `NappletGlobal`

Type for the runtime-injected `window.napplet` namespace. Domain properties are optional: presence means the runtime exposes that NAP, absence means it is unavailable.

```ts
if (window.napplet?.relay) {
  await window.napplet.relay.query([{ kinds: [1], limit: 1 }]);
}
```

#### `IntentApi`

Intent calls derive archetype and action from the URI. An `ok: true` result means the runtime accepted delivery responsibility and includes the normalized identity and handler catalog identifier; an `ok: false` result includes `error`. Targets receive runtime-attested `IntentDelivery` values through `onDelivery`, including deliveries retained before registration. `sender` is the runtime-attested source catalog identifier. A shell replay to a selected instance is an ordinary delivery whose `sender` is the target's own catalog identifier. Deliveries carry no `id`. This follows the [NAP-INTENT selected-instance delivery draft](https://github.com/napplet/naps/pull/128). Behavior hints are `focus` and `reuse`. This non-normative guidance defers to the living [NAP-INTENT](https://github.com/napplet/naps/blob/master/naps/NAP-INTENT.md).

```ts
const result = await window.napplet.intent?.open('napplet:profile/open', { payload: { pubkey: 'abc123' }, behavior: { reuse: false } });
if (result?.ok) {
  console.log(`Accepted by ${result.handler}`);
} else {
  throw new Error(result?.error ?? 'intent not accepted');
}
```

Intent calls derive archetype and action from the URI. An `ok: true` result means the runtime accepted delivery responsibility and includes the normalized identity and handler catalog identifier; an `ok: false` result includes `error`. Targets receive runtime-attested `IntentDelivery` values through `onDelivery`, including deliveries retained before registration. `sender` is the runtime-attested source catalog identifier. A shell replay to a selected instance is an ordinary delivery whose `sender` is the target's own catalog identifier. Deliveries carry no `id`. This follows the [NAP-INTENT selected-instance delivery draft](https://github.com/napplet/naps/pull/128). Behavior hints are `focus` and `reuse`. This non-normative guidance defers to the living [NAP-INTENT](https://github.com/napplet/naps/blob/master/naps/NAP-INTENT.md).

---

### NAP Dispatch Infrastructure

The dispatch system allows NAP modules to self-register at import time. Inbound messages are routed to the correct NAP handler based on the domain prefix extracted from `message.type` (the part before the first `.`). The exported helper names (`registerNap`, `NapHandler`, `NapDispatch`) are retained for package compatibility.

#### `createDispatch()`

Factory that returns an isolated `{ registerNap, dispatch, getRegisteredDomains }` backed by its own `Map<string, NapHandler>`. Use for testing or multi-instance scenarios.

```ts
function createDispatch(): NapDispatch;
```

```ts
import { createDispatch } from '@napplet/core';

const { registerNap, dispatch } = createDispatch();
registerNap('relay', handleRelayMessage);
dispatch({ type: 'relay.subscribe' }); // true
```

#### `registerNap(domain, handler)`

Register a handler for a NAP domain on the module-level singleton registry. NAP modules call this at import time.

```ts
const registerNap: (domain: string, handler: NapHandler) => void;
```

```ts
import { registerNap } from '@napplet/core';

registerNap('relay', (msg) => {
  // handles all relay.* messages
  console.log('relay message:', msg.type);
});
```

Throws if the domain is already registered.

#### `dispatch(message)`

Dispatch a message to the handler matching its domain prefix. Returns `true` if a handler was found and called.

```ts
const dispatch: (message: NappletMessage) => boolean;
```

```ts
import { dispatch } from '@napplet/core';

dispatch({ type: 'relay.subscribe' });  // true (if relay handler registered)
dispatch({ type: 'unknown.action' });   // false
dispatch({ type: 'malformed' });         // false (no dot)
```

The domain is extracted by splitting `message.type` on the first `.`. A type with no `.` or an empty domain prefix returns `false` without throwing.

#### `getRegisteredDomains()`

Return all currently registered domain strings from the singleton registry.

```ts
const getRegisteredDomains: () => string[];
```

```ts
import { getRegisteredDomains } from '@napplet/core';

getRegisteredDomains(); // ['relay', 'identity', 'storage']
```

#### `NapHandler`

Callback type for NAP message handlers.

```ts
type NapHandler = (message: NappletMessage) => void;
```

#### `NapDispatch`

Interface returned by `createDispatch()`.

```ts
interface NapDispatch {
  registerNap: (domain: string, handler: NapHandler) => void;
  dispatch: (message: NappletMessage) => boolean;
  getRegisteredDomains: () => string[];
}
```

---

### Protocol Types

Types shared by all napplet packages for Nostr event structures and the capability system.

#### `NostrEvent`

Standard Nostr event structure (used by relay NAP and identity NAP).

```ts
interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}
```

#### `NostrFilter`

Subscription filter (used by relay NAP for `relay.subscribe` and `relay.query`).

```ts
interface NostrFilter {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
  [key: `#${string}`]: string[] | undefined; // tag filters, e.g. '#t', '#e'
}
```

#### `Capability`

String union type listing all 10 protocol capability strings.

```ts
type Capability =
  | 'relay:read' | 'relay:write'
  | 'cache:read' | 'cache:write'
  | 'hotkey:forward'
  | 'sign:event' | 'sign:nip04' | 'sign:nip44'
  | 'state:read' | 'state:write';
```

Shell implementations use bitfield constants (`CAP_*`) for fast runtime checks. `Capability` strings are the human-readable protocol-level representation.

#### `ALL_CAPABILITIES`

`readonly Capability[]` containing all 10 capability strings.

```ts
for (const cap of ALL_CAPABILITIES) {
  console.log(cap); // 'relay:read', 'relay:write', ...
}
```

#### `Subscription`

Handle returned by `relay.subscribe()` and `inc.on()`.

```ts
interface Subscription {
  close(): void;
}
```

#### `EventTemplate`

Unsigned event template passed to `relay.publish()`.

```ts
interface EventTemplate {
  kind: number;
  content: string;
  tags: string[][];
  created_at: number;
}
```

---

### Protocol Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `PROTOCOL_VERSION` | `'4.0.0'` | Current napplet-shell protocol version (JSON envelope era, NIP-5D v4) |
| `SHELL_BRIDGE_URI` | `'napplet://shell'` | URI identifying the shell bridge in relay tags |
| `REPLAY_WINDOW_SECONDS` | `30` | Maximum event age (seconds) for replay protection |

---

### Topic Constants

The `TOPICS` object holds the stable napplet convention topics for INC. Topic strings are passed directly in `inc.emit` and `inc.subscribe` payloads. NAP-INC carries napplet-to-napplet messages only, so there are no shell command topics.

```ts
import { TOPICS } from '@napplet/core';

TOPICS.NOTE_OPEN    // 'napplet:note/open'
TOPICS.PROFILE_OPEN // 'napplet:profile/open'
TOPICS.DM_OPEN      // 'napplet:dm/open'
```

Convention topic strings are opaque and route only when the sender and subscriber use the same string. They do not define a payload schema, Nostr event kind, query, wildcard, prefix, or canonicalization rule; receivers validate any local payload choice themselves.

---

## Types

```ts
import type {
  NappletMessage, NapDomain,
  NapHandler, NapDispatch,
  NostrEvent, NostrFilter, Capability,
  Subscription, EventTemplate, NappletGlobal,
} from '@napplet/core';
```

| Type | Description |
|------|-------------|
| `NappletMessage` | Base interface for all JSON envelope messages |
| `NapDomain` | Union of the active NAP domain strings |
| `NapHandler` | Callback type for domain handlers |
| `NapDispatch` | Interface returned by `createDispatch()` |
| `NostrEvent` | Nostr event structure |
| `NostrFilter` | Subscription filter for relay NAP |
| `Capability` | Human-readable capability string union |
| `Subscription` | Handle with `close()` returned by subscribe/on |
| `EventTemplate` | Unsigned event template for publishing |

## Boundary Helpers (clone-safety)

NAP shims cross the napplet ⇄ shell boundary by structured-cloning a JSON envelope through `postMessage`. Framework reactive values — Svelte 5 `$state`, Vue `reactive`, Solid stores — are `Proxy` objects that are **not** structured- cloneable, so a naive `postMessage` throws `DataCloneError`, which gets silently swallowed in async paths (the envelope never crosses the boundary). These helpers make that loud or transparent.

| Export | Description |
|--------|-------------|
| `sendEnvelope(target, message, targetOrigin?)` | The single boundary chokepoint shims post through. Per the active mode it posts as-is, snapshot-recovers a non-cloneable arg, or throws a loud, synchronous, actionable error. |
| `toCloneableSnapshot(value)` | Deep snapshot stripping reactive proxies into plain objects/arrays while preserving binary (`Uint8Array`/`ArrayBuffer`), `Date`, `RegExp`, `Map`, `Set`, and cycles. Lossless for binary (unlike `JSON`); functions/symbols throw. |
| `setCloneMode(mode)` / `getCloneMode()` | `'auto'` (default: post as-is, snapshot-and-retry on `DataCloneError`, warn once), `'strict'` (throw, never recover), or `'snapshot'` (eagerly snapshot every envelope). |
| `clearCloneWarnings()` | Reset the once-per-type auto-recovery warnings. |

```ts
import { setCloneMode, toCloneableSnapshot } from '@napplet/core';

// Default 'auto' handles reactive state transparently on the failure path.
// Or normalize explicitly:
napplet.outbox.subscribe(toCloneableSnapshot(filters), { relays });
// Or globally:
setCloneMode('snapshot');
```

These are SDK plumbing only — identical plain envelopes reach the wire, so they add no protocol surface.

## Integration Note

`@napplet/core` is consumed by all packages in the napplet ecosystem for envelope types and NAP dispatch.

- **In this repo:** `@napplet/shim`, `@napplet/sdk`, and `@napplet/vite-plugin` import `NappletMessage`, `NapDomain`, and all shared protocol types from `@napplet/core`.
- **`@napplet/nap` domain modules** (`@napplet/nap/relay`, `@napplet/nap/identity`, `@napplet/nap/storage`, `@napplet/nap/inc`, `@napplet/nap/keys`, `@napplet/nap/media`, `@napplet/nap/notify`, `@napplet/nap/config`, `@napplet/nap/link`, `@napplet/nap/lists`, and other active domain subpaths): extend `NappletMessage` for their domain-specific message types and call `registerNap` at import time.

## Protocol Reference

- [NIP-5D](https://github.com/nostr-protocol/nips/pull/2303) -- Napplet-shell protocol specification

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

### GAMEPAD integration

`GamepadState`, `Gamepad`, `GamepadButton`, `GamepadSlot`, `GamepadApi`, and the `gamepad` domain are exported for the proposed [NAP-GAMEPAD](https://github.com/napplet/naps/pull/108). Its fire-and-forget envelopes carry no correlation id.
### Navigation types

`NapDomain` and `NAP_DOMAINS` include `navigation`; `NappletGlobal.navigation` is an optional `NavigationApi` with `report(report): Promise<NavigationResult>` and `get(): Promise<NavigationResult>`. Core exports `NavigationJsonValue`, `NavigationLocation`, `NavigationReport`, `NavigationEntry`, `NavigationView`, `NavigationError`, and `NavigationResult`. Reports describe one committed location; entries and the current index are runtime-owned result fields. `NavigationResult` distinguishes accepted results from structured rejection codes while carrying the retained view in either case.

This non-normative type guide follows the [NAP-NAVIGATION draft](https://github.com/napplet/naps/pull/126) and [NAP-INTENT delivery draft](https://github.com/napplet/naps/pull/128). `IntentDelivery` has no `id`, and `sender` is always a catalog identifier; a history revisit arrives as an ordinary delivery whose `sender` is the target's own. `sender` grants no authority and a delivery doesn't prove completion.

### LLM types

`LlmApi`, the LLM records (`LlmRequirements`, `LlmModel`, `LlmGenerationRequest`, `LlmMessage`, `LlmPart`, `LlmTool`, `LlmToolChoice`, `LlmToolCallPart`, `LlmThinkingPart`, `LlmGeneration`, `LlmDelta`, `LlmFailure`), and the `llm` domain describe the optional `NappletGlobal.llm` binding for user-selected, runtime-mediated inference. `LlmErrorCode` names the specification categories while staying open, because unknown codes remain failures. This non-normative type guide defers to the living [NAP-LLM proposal](https://github.com/napplet/naps/pull/134).

## Catalog types

`CatalogApi`, `CatalogSnapshot`, `NappletIdentity`, `NappletDescriptor`, `ArchetypeDescriptor`, `IntentDescriptor`, and `ArchetypeHandler` describe the [NAP-CATALOG draft](https://github.com/napplet/naps/pull/95). `NappletGlobal.catalog` is optional; `NapDomain` and `NAP_DOMAINS` include `catalog`. This is non-normative package guidance.

### Torrent types

`TorrentApi`, torrent record types, and the `torrent` domain describe the optional `NappletGlobal.torrent` transfer binding. Types include v1/v2/hybrid hashes, verified read results, metadata exports, revisioned settings, and job retention; they do not import Nostr event or relay result schemas. This non-normative type guide defers to the living [NAP-TORRENT proposal](https://github.com/napplet/naps/blob/nap-torrent/naps/NAP-TORRENT.md).

### Soulseek types

`SoulseekApi`, the Soulseek records (`SoulseekInfo`, `SoulseekQuery`, `SoulseekFile`, `SoulseekQueryPage`, `SoulseekTransfer`, `SoulseekChunk`, `SoulseekFailure`), and the `soulseek` domain describe the optional `NappletGlobal.soulseek` binding. Byte counts are canonical decimal text and failures use the closed `SoulseekErrorCode` set. This non-normative type guide defers to the living [NAP-SOULSEEK proposal](https://github.com/napplet/naps/pull/135).

### Clocked dataflow

The [reviewed experimental NAP-FLOW text](https://github.com/napplet/naps/blob/6a8139cd/naps/NAP-FLOW.md) uses the [Web projection's payload and transfer proposal](https://github.com/napplet/naps/pull/166). Current [NIP-5D wording](https://github.com/nostr-protocol/nips/pull/2303) still specifies JSON objects, so this binary binding remains experimental rather than shipped protocol. `FlowHandle` identifies an authorized processor and its clock. A processor can reply out of order, explicitly fail one pull and observe a cancellation. A successful local send reports acceptance by the binding. It provides no receipt from the remote endpoint.

For an existing [NIP-5D](https://github.com/nostr-protocol/nips/pull/2303) prelude, `createFlow(post, schedule?)` accepts a synchronous sender on its authenticated private transport. Expose only `binding.api` as `window.napplet.flow`. Pass authenticated deliveries to `binding.receive(message)` in order. When dispatching from a port event, supply a trusted task scheduler captured before guest code starts. A microtask still lets a guest callback recover the carrier from `window.event`. The deferred queue holds at most 1,024 envelopes and drains on one scheduled task. Terminal traffic for retained flows is preserved through exhaustion; a new opening that cannot be retained receives one close request unless it closes before drain. The shell must bound bytes before posting. Omit the scheduler only if dispatch already happens outside the port event task. On replacement, revocation, or private-transport loss, retire the binding through that scheduler. Never expose the sender, receiver or a port to guest code. The sender must preserve structured values, pass any supplied transfer list to the sole recipient and return false on local refusal. A transport exception ends the flow.

`inspectFlowPayload(payload, transfer?, onBytes?)` checks the FLOW value profile without cloning or detaching anything. All operations are local, including format selection. URLs and operation-shaped records remain data even when the session has unrelated grants. A shell must keep FLOW independent of networking and signer services. The sender must isolate sensitive bytes because a typed view exposes the entire backing store. The optional callback reports the local byte charge and distinct reachable stores. This Web binding allows 256 live flows per registration, 1,024 credits per flow, 1,024 pending deliveries per kind, 256 MiB per payload and across undelivered payloads, and 65,536 visited values to depth 32. These bounds, including the live-flow limit, are implementation policy rather than NAP-FLOW maxima.

Embedders can reproduce the factory expression without an additional bootstrap. Check out a reviewed commit, install with `pnpm install --frozen-lockfile`, and run the following from the repository root. Record the full commit and checksums with the embedded files. The expressions define functions and perform no installation.

```sh
pnpm --filter @napplet/core build
node scripts/render-flow.mjs binding > flow.js
node scripts/render-flow.mjs payload > payload.js
git rev-parse HEAD
shasum -a 256 flow.js payload.js
```
