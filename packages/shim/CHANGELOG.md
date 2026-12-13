# @napplet/shim

## 0.44.0

### Minor Changes

- d377b3e: Require `info` on `upload.info.result` and `status` on
  `upload.status.result`, matching the NAP-UPLOAD wire table (`id`, `info`,
  `error?` and `id`, `status`, `error?`).

  `UploadInfoResultMessage.info` and `UploadStatusResultMessage.status` are now
  required. `upload.info()` and `upload.status()` now reject with the top-level
  `error` when it is present, even if a payload accompanies it, and still reject
  a result that omits its payload. A shell with nothing to disclose can answer
  `upload.info` with `info: { rails: [] }`. `upload.upload.result` is unchanged.

  The conformance envelope specs require `info` (object) on `upload.info.result`
  and `status` (object) on `upload.status.result`.

### Patch Changes

- Updated dependencies [d377b3e]
  - @napplet/nap@0.46.0

## 0.43.1

### Patch Changes

- 0fc9208: The bundled `prelude.global` picks up the INC binding change: a full
  unclaimed inbound-handle buffer closes the arriving channel instead of
  evicting the oldest retained one.
- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
  - @napplet/core@0.46.0
  - @napplet/nap@0.45.1

## 0.43.0

### Minor Changes

- 56205ad: Match `cvm.discover.result`, `intent.available.result`, and
  `intent.handlers.result` field optionality to the NAP text.

  `CvmDiscoverResultMessage` is now a union of `CvmDiscoverSuccessResultMessage`
  (`servers` required, no `error`) and `CvmDiscoverErrorResultMessage` (`error`,
  no `servers`), following NAP-CVM §Error Handling: "On a shell error, success
  payload fields MUST be omitted. On success, the operation's payload is
  required." `cvm.discover()` now rejects a result that has neither field
  instead of resolving `[]`.

  `IntentAvailableResultMessage.availability` and
  `IntentHandlersResultMessage.handlers` are now required, matching the
  NAP-INTENT wire table (`id`, `availability`, `error`? and `id`, `handlers`,
  `error`?). `intent.available()` and `intent.handlers()` now reject with the
  top-level `error` when it is present, even if a payload accompanies it, and
  still reject a result that omits its payload.

  The conformance envelope specs require `availability` (object) and `handlers`
  (array) on the intent query results and only `id` on `cvm.discover.result`.

### Patch Changes

- Updated dependencies [56205ad]
  - @napplet/nap@0.45.0

## 0.42.0

### Minor Changes

- 0d9a9fa: Follow NAP-RESOURCE canonical base64 wire bytes and stop decoding
  `data:` URLs in the shim.

  Every wire `blob` (`resource.bytes.result`, `resource.bytesMany.result` items,
  and `ResourceSidecarEntry`) is now canonical padded base64 text
  (`ResourceBytes`). The shim strictly validates it and decodes it into a `Blob`
  typed with the runtime-classified `mime`, so `window.napplet.resource.bytes()`
  / `bytesMany()` still return Blobs. A non-canonical encoding, a `Blob`, an
  `ArrayBuffer`, or an integer array on the wire rejects the call, and bad
  sidecar entries are skipped instead of cached.

  `data:` URLs, bare `nhash` aliases, and malformed URLs now go to the runtime,
  which applies the size cap, MIME sniffing, and SVG rasterization NAP-RESOURCE
  requires and answers with `invalid-request` where needed. `ResourceScheme`
  gains `hashtree`, and the conformance reference shell answers with base64.

  Migration for shells: send `blob: btoa(binary)`-style canonical base64 instead
  of a `Blob`, for example
  `{ type: 'resource.bytes.result', id, blob: 'AAEC/w==', mime: 'application/octet-stream' }`.

  Napplets reading `RelayEventResult.sidecar.resources` directly now see base64
  text in `blob`, and entries that failed decoding are removed from the result.
  Call `window.napplet.resource.bytes(url)` instead: hydrated URLs resolve from
  cache as Blobs without a round-trip.

### Patch Changes

- Updated dependencies [0d9a9fa]
  - @napplet/core@0.45.0
  - @napplet/nap@0.44.0

## 0.41.1

### Patch Changes

- 534b9ca: Make the `prelude.global` activation global single-use.
  `globalThis.NappletShimPrelude` is now a configurable, non-enumerable
  property, and the first `install({ domains })` call deletes it before
  installing `window.napplet`. Napplet code that runs later can no longer call
  it to give itself extra domains (NIP-5D §Security: runtime injection is
  limited to the `window.napplet` namespace). The activation call shells render
  is unchanged.

## 0.41.0

### Minor Changes

- 4f7798d: Support NAP-WEBRTC byte payloads, delivery options, limits, and
  stats.

  - `@napplet/nap/webrtc/types` adds `WebrtcSendBytesMessage`
    (`webrtc.sendBytes`, `id`, `sessionId`, `bytes`) to `WebrtcOutboundMessage`
    and `WebrtcSendBytesResultMessage` (`webrtc.sendBytes.result`, `id`,
    `error?`) to `WebrtcInboundMessage`.
  - `window.napplet.webrtc.sendBytes(sessionId, bytes)`, `webrtc.sendBytes` in
    `@napplet/sdk`, and `webrtcSendBytes` / `sendBytes` in `@napplet/nap/webrtc`
    send canonical padded base64 text and reject with the shell's error (for
    example `unsupported`).
  - `@napplet/core` adds `WebrtcBytes`, the `bytes` and `stats` members of
    `WebrtcEvent`, optional `ordered` / `maxRetransmits` on `WebrtcOpenRequest`,
    and optional `ordered` / `maxRetransmits` / `maxPayloadBytes` on
    `WebrtcSession`.
  - The conformance validator knows `webrtc.sendBytes` (outbound, `bytes`
    string) and `webrtc.sendBytes.result`, and the reference shell acknowledges
    `webrtc.sendBytes`.

### Patch Changes

- Updated dependencies [4f7798d]
  - @napplet/core@0.44.0
  - @napplet/nap@0.43.0

## 0.40.1

### Patch Changes

- b16959e: Point the npm `repository` metadata at the public repository,
  `https://github.com/napplet/web`. The previous URL returned 404, so the
  repository link on npm and in tooling that follows package metadata was
  broken.
- Updated dependencies [b16959e]
  - @napplet/core@0.43.1
  - @napplet/nap@0.42.1

## 0.40.0

### Minor Changes

- 91a044f: Support NAP-MEDIA session retirement and transition reasons.

  - `@napplet/nap/media/types` adds `MediaSessionEndedMessage`
    (`media.session.ended`, shell -> napplet, `sessionId`, `reason`) to
    `MediaResultMessage`, and an optional `reason` on `media.state` and
    `media.command`. `@napplet/core` exports `MediaSessionEnded` and adds
    `reason?` to `MediaState`.
  - `window.napplet.media.onEnded(sessionId, callback)`, `media.onEnded` in
    `@napplet/sdk`, and `mediaOnEnded` in `@napplet/nap/media` deliver the
    retirement once. The binding retains the record until teardown, so a handler
    registered after retirement still receives it, and it drops later state,
    capability, control, and command messages for that session.
  - `destroySession` keeps `onEnded` handlers registered until the shell's
    `media.session.ended` arrives.
  - `sendCommand` takes an optional `reason`, `onCommand` callbacks receive
    `(action, value?, reason?)`, and `onState` passes `reason` through.
  - The conformance validator knows `media.session.ended` as an inbound
    envelope, and the reference shell answers `media.session.destroy` with
    `media.session.ended` (`reason: "destroyed"`).
- df6095f: Align NAP-RESOURCE bulk reads and Blossom hints with the current
  draft: `resource.bytesMany` carries `urls`, and server hints ride inside
  BUD-10 `blossom:` URIs.

  **Breaking:**

  - `ResourceBytesManyMessage` carries `urls: string[]` instead of `requests`,
    and `bytesMany(urls, opts?)` takes URL strings in `window.napplet.resource`,
    `@napplet/sdk`, and `@napplet/nap/resource`. Passing request objects now
    rejects with `invalid-request` before anything is posted.
  - The out-of-band Blossom server list is retired.
    `ResourceBytesMessage.servers`, the `servers` option on `bytes(url, opts?)`,
    `ResourceBytesRequest`, and `ResourceInfo.maxServers` are removed. Put
    BUD-10 `xs` / `as` / `sz` hints in the `blossom:<sha256>.<ext>` URI instead.
  - The conformance validator requires a non-empty `urls` list of strings on
    `resource.bytesMany`, so a `requests` envelope fails with `missing-field`.
    The reference shell answers from `urls` and no longer reports `maxServers`.

  Migration:
  `bytesMany([{ url: a }, { url: b, servers: ['https://cdn.example'] }])`
  becomes `bytesMany([a, 'blossom:<sha256>.<ext>?xs=cdn.example'])`.

### Patch Changes

- Updated dependencies [645fc4a]
- Updated dependencies [91a044f]
- Updated dependencies [df6095f]
  - @napplet/nap@0.42.0
  - @napplet/core@0.43.0

## 0.39.0

### Minor Changes

- Align CVM registry bindings with the selector-based NAP-CVM draft. Pass
  `{ family }` or `{ schemaHash }` to `registry.has`, `describe`, and `call`
  (including named helpers), replacing string-family arguments. Move
  `options.schemaHash` into the selector; `options.server` remains the provider
  pin. Registry entries now require `schemaHashes` and per-tool `schemaHash`,
  with an optional family label. Add the `category` query hint and accept
  selector envelopes in conformance validation.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.42.0
  - @napplet/nap@0.41.0

## 0.38.1

### Patch Changes

- Updated dependencies [c956b0f]
  - @napplet/core@0.41.0
  - @napplet/nap@0.40.0

## 0.38.0

### Minor Changes

- 6039389: Support the NAP-NAVIGATION draft with typed report/get APIs, runtime
  injection, SDK and NAP subpaths, manifest requirement inference, and
  endpoint-scoped reference history. The conformance runtime validates
  advertised invocation parameters, preserves revision ordering, and revisits
  retained entries through correlated intent deliveries. Browser and CLI
  conformance runs bind navigation eligibility to the host-verified manifest.
  Navigation is cataloged as exploratory, so hosts using `selectNapDomains` need
  a named opt-in.

  Implement the companion NAP-INTENT delivery draft: `IntentDelivery.id` is now
  required and `sender` accepts `null` for shell-originated requests. Runtime
  integrations must assign a non-reused delivery ID within each target endpoint
  lifetime, preserve it on retries, and derive sender provenance themselves.
  This is a breaking pre-1.0 contract change.

  These interfaces follow the published drafts in napplet/naps#126 and
  napplet/naps#128; they remain subject to upstream revision.
- 926959f: Support the proposed NAP-CATALOG read-only discovery contract. Add
  typed snapshots, catalog SDK and layered NAP exports, allowlisted runtime
  injection, reference-shell discovery and envelope validation, and catalog
  capability inference. Catalog queries work independently of intent dispatch
  and shell readiness. See https://github.com/napplet/naps/pull/95 for the
  living draft.
- cc27254: Add the draft NAP-SOULSEEK contract (napplet/naps#135) across types,
  domain helpers, runtime injection, SDK, manifest inference, and conformance
  tooling. The `soulseek` domain exposes the fourteen request/result operations
  for runtime-mediated search, peer browsing, paginated immutable snapshots,
  endpoint-owned transfers, bounded base64 reads, user-mediated saving, and
  release. Failures reject with the specification error code; 64-bit byte counts
  travel as canonical decimal text. Accounts, peer networking, storage, content
  disclosure, and saving remain owned by the host runtime.
- fd715ac: Add the transfer-only draft NAP-TORRENT contract across types, domain
  helpers, runtime injection, SDK, manifest inference, and conformance tooling.
  Support full v1/v2/hybrid identities, bounded verified reads, metadata export,
  separate file disclosure actions, cancellation, revisioned settings, and
  retention/recovery schemas. Discovery, Nostr event conversion, publishing, and
  comments remain outside the torrent domain. Torrent engines, consent, storage,
  and network policy remain owned by the host runtime.

### Patch Changes

- Updated dependencies [6039389]
- Updated dependencies [926959f]
- Updated dependencies [cc27254]
- Updated dependencies [fd715ac]
  - @napplet/core@0.40.0
  - @napplet/nap@0.39.0

## 0.37.0

### Minor Changes

- ad26f5b: Add support for the proposed NAP-BLOSSOM domain: typed blob
  operations, ordered BUD-03 server-list helpers, local BUD-10 URI helpers,
  optional runtime injection and SDK subpath exports. Conformance validates
  Blossom request envelopes and provides deterministic unavailable responses
  without network or signing access. Vite requirement inference recognizes
  Blossom imports while preserving explicit optional declarations.

### Patch Changes

- Updated dependencies [ad26f5b]
  - @napplet/core@0.39.0
  - @napplet/nap@0.38.0

## 0.36.0

### Minor Changes

- bf4c649: Follow the living NAP-LLM draft (napplet/naps#134 with the merged
  tool-use revision #138). Breaking: `LlmGeneration.text` is replaced by
  `content` parts (`text`, `thinking`, `toolCall`), and `llm.delta` now carries
  `start` / `delta` / `end` block events with `block` and `blockIndex`. Added:
  tool definitions and `toolChoice`, `toolCall` and `thinking` parts, the
  `toolResult` role with `isError`, `maxTokens` and `temperature`,
  `finish: "toolUse"`, cache and reasoning usage counts, and `tools` /
  `toolChoiceModes` on requirements and models. The SDK adds `llmText` and
  `llmToolCalls`. Conformance validates tool requests and result adjacency, and
  the reference shell streams block lifecycles and returns tool calls on request
  without executing them.

### Patch Changes

- Updated dependencies [bf4c649]
  - @napplet/core@0.38.0
  - @napplet/nap@0.37.0

## 0.35.0

### Minor Changes

- 180297b: Follow NIP-5D port-bound identity
  ([nostr-protocol/nips#2303](https://github.com/nostr-protocol/nips/pull/2303),
  from dskvr/nips#14). The runtime now creates a `MessageChannel` before any
  napplet script runs, keeps one port private, and hands the other to the shell
  once with `window.parent.postMessage({ type: "napplet.hello" }, '*', [port])`.
  Every NAP envelope in both directions travels over that port, and window-level
  messages no longer reach the shims. Shells must bind the napplet's
  `(dTag, artifactHash)` to that port, answer only over it, and revoke the
  napplet and remove its frame on a second hello, any other window-level
  message, a second `load` or the port closing. Shells that key sessions on the
  iframe `Window` or reply with `iframeWindow.postMessage` must move to the
  port.

  - `@napplet/core`: adds `sendPortEnvelope` and `EnvelopePort` with the same
    clone-mode handling as `sendEnvelope`.
  - `@napplet/nap`: adds the `@napplet/nap/boundary` subpath (`connectShell`,
    `postToShell`, `onShellMessage`). The relay and storage shims listen on the
    port.
  - `@napplet/shim`: `installNappletGlobal` and the prelude open the channel and
    send the single `napplet.hello` before installing domains.
  - `@napplet/conformance`: the boot harness and `attachReferenceShell` bind the
    hello port (`attachReferenceShell` now takes `{ host, expectedSource }`,
    returns a `PortBinding`, and no longer takes `target`). Adds
    `bindNappletPort`, `transportViolations` on boot results and contexts, the
    `wire/port-only` check and the `lifecycle/keeps-verified-document` advisory.
  - `@napplet/conformance-cli`: bundles the new harness, so napplets that post
    at window level now fail `wire/port-only`.

### Patch Changes

- Updated dependencies [180297b]
  - @napplet/core@0.37.0
  - @napplet/nap@0.36.0

## 0.34.0

### Minor Changes

- 5da4f29: Expose release-time NAP implementation maturity separately from
  upstream proposal state through `NAP_IMPLEMENTATIONS`, `getNapImplementation`,
  and `selectNapDomains`. The supported-only selector intersects explicit host
  candidates with allowed maturity levels and named opt-ins, returning exclusion
  reasons without granting support or permissions. All maturity levels remain
  subject to API changes.

  The side-effect-free shim prelude accepts optional maturity policy while
  preserving existing explicit allowlists and legacy root-import behavior. The
  reference browser host applies the same resolved domain set to injection and
  dispatch, including direct-message attempts. Normal conformance runs retain
  full-domain coverage. Documentation tables and domain labels derive from the
  implementation catalog.

### Patch Changes

- Updated dependencies [5da4f29]
  - @napplet/core@0.36.0
  - @napplet/nap@0.35.1

## 0.33.0

### Minor Changes

- 237c681: Add the draft NAP-LLM contract (napplet/naps#134) across types,
  domain helpers, runtime injection, SDK, manifest inference, and conformance
  tooling. The `llm` domain exposes `select`, `describe`, `generate`, and
  `cancel` for user-selected, runtime-mediated language model inference, with
  optional ordered `llm.delta` streaming, an exposed generation `requestId`, and
  abort-signal cancellation. Failures reject with the specification error code;
  unknown codes remain failures. Connections, credentials, disclosure consent,
  and provider access stay owned by the host runtime.

### Patch Changes

- Updated dependencies [237c681]
  - @napplet/core@0.35.0
  - @napplet/nap@0.35.0

## 0.32.0

### Minor Changes

- Add the proposed NAP-GAMEPAD cached API, types and subpaths, runtime binding,
  envelope validation, conformance injection, and optional manifest-domain
  inference. The coordinated CLI runner follow-up selects these packages after
  publication. Publish Kehto Paja 0.21.0 before the screenshot package release;
  conformance CLI 0.3.4 is included in this package set. Native Gamepad API
  replacement remains deferred pending clarification of the proposal and NIP-5D
  namespace-only injection restriction.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.34.0
  - @napplet/nap@0.34.0

## 0.31.0

### Minor Changes

- Follow the NAP-INTENT lifecycle and manifest amendments: accept authoritative
  convention URIs and naddr recommendations, expose acceptance results and
  buffered onDelivery callbacks, and discover opaque catalog identifiers with
  parameter contracts. Restore the optional NAP-SHELL environment API
  independently of other domain calls. Align INC provenance with authenticated
  endpoint identifiers and deliver theme/identity updates only for exposed
  domains.

  INTENT callers migrate from archetype/request arguments to invoke(uri,
  options) and open(uri, options), from handled/windowId to acceptance, and from
  candidate dTag to id/contracts. Existing IntentOpenOptions and named SDK
  helpers remain exported with the URI signatures. CLI helper extraction
  preserves existing exports and behavior.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.33.0
  - @napplet/nap@0.33.0

## 0.30.0

### Minor Changes

- 19e0029: Adopt the NAP-RESOURCE server-hint amendment: `bytes` carries
  optional advisory Blossom `servers`, `bytesMany` accepts per-resource request
  objects, `ResourceInfo` exposes optional `maxServers`, and conformance emits
  the amended envelopes.

### Patch Changes

- Updated dependencies [19e0029]
  - @napplet/core@0.32.0
  - @napplet/nap@0.32.0

## 0.29.2

### Patch Changes

- Updated dependencies [b3f0007]
  - @napplet/nap@0.31.2

## 0.29.1

### Patch Changes

- 1861f4d: Restore maintainable module boundaries without changing protocol
  behavior.
- Updated dependencies [1861f4d]
  - @napplet/core@0.31.1
  - @napplet/nap@0.31.1

## 0.29.0

### Minor Changes

- d201bd0: Add the `fs` NAP domain — shell-mediated virtual filesystem access
  ([NAP-FS](https://github.com/napplet/naps/pull/88)).

  Ships the virtual filesystem operations — `info`, `pickFile`, `pickFiles`,
  `pickDirectory`, `pickSaveFile`, `stat`, `list`, `read`, `write`, `mkdir`,
  `remove`, `move`, `watch`, `unwatch` — plus the runtime-pushed `fs.changed`
  event, reachable through `window.napplet.fs`, `@napplet/nap/fs`, and
  `@napplet/sdk`. The runtime owns host paths, mounts, backing store,
  normalization, policy, and authorization; the napplet sees only virtual paths.

  Byte transfer uses RFC 4648 standard padded base64 text for `fs.write.data`
  and `FsReadResult.data` on the JSON wire. `FsLimits.maxReadBytes`,
  `FsLimits.maxWriteBytes`, byte range options, and read/write result counts
  refer to decoded bytes.

- d201bd0: Add NAP-FS picker support for `pickFile`, `pickFiles`,
  `pickDirectory`, and `pickSaveFile`, including typed picker result shapes,
  shim and SDK helpers, injected `window.napplet.fs` methods, and conformance
  coverage for the new `fs.pick*` envelopes.

### Patch Changes

- Updated dependencies [d201bd0]
- Updated dependencies [d201bd0]
  - @napplet/core@0.31.0
  - @napplet/nap@0.31.0

## 0.28.0

### Minor Changes

- 7b67562: Align INC and INTENT with their merged canonical contracts.

  INC topic subscriptions now receive one `IncEvent` containing the exact topic,
  runtime-attested sender, and optional payload. The runtime no longer
  fabricates a Nostr event. INC also exposes the symmetric channel API through
  `channel.open`, `channel.onOpened`, `channel.list`, and `channel.broadcast`;
  channel handles support `emit`, `on`, `onClosed`, and `close`, including
  bounded early-notification replay and terminal close retention.

  INTENT now accepts `invoke(request)` and `open(archetype, payload?, opts?)`,
  supports `behavior.newWindow`, and returns the canonical structured result
  with required `ok`, `archetype`, `action`, and `handled` fields. Remove the
  unmerged URI invocation, `onDelivery`, `intent.deliver`, and acceptance-only
  result model.

  Archetype metadata now emits only the canonical
  `["archetype", slug, convention]` shape. Remove the draft-only `eventKinds`
  option and trailing `kind:<number>` fields.

### Patch Changes

- Updated dependencies [7b67562]
  - @napplet/core@0.30.0
  - @napplet/nap@0.30.0

## 0.27.0

### Minor Changes

- dd7b3a7: Adopt the draft PR #89-#91 convention and intent contracts across the
  public types, bindings, runtime injection, manifest tooling, CLI, and
  reference shell: queryless exact identities with URI-to-text-payload
  transposition at `emit` and `invoke`/`open`, runtime-attested sender,
  immediate acceptance followed by source-independent no-ID target delivery, and
  optional same-tag event-kind discovery metadata.

### Patch Changes

- Updated dependencies [dd7b3a7]
  - @napplet/core@0.29.0
  - @napplet/nap@0.29.0

## 0.26.8

### Patch Changes

- Updated dependencies [0c76ded]
  - @napplet/core@0.28.0
  - @napplet/nap@0.28.0

## 0.26.7

### Patch Changes

- 35a593a: Improve the JSR-facing package overview and README content for CLI,
  conformance, shim, and Vite plugin packages.

## 0.26.6

### Patch Changes

- 954b6bb: Improve JSR score readiness with module docs and explicit public API
  types.
- Updated dependencies [954b6bb]
  - @napplet/nap@0.27.3

## 0.26.5

### Patch Changes

- f63f8af: Align NAP-CVM with the live registry API by adding `cvm.registry.*`
  wire types, helpers, injected runtime surface, and conformance coverage.
- 22d2e45: Align NAP-RESOURCE public type and docs with the canonical `htree:`
  resource scheme.
- Updated dependencies [e60f8a6]
- Updated dependencies [dd2b0bc]
- Updated dependencies [ae5eecf]
- Updated dependencies [bf246df]
- Updated dependencies [d88d674]
- Updated dependencies [f63f8af]
- Updated dependencies [22d2e45]
  - @napplet/core@0.27.1
  - @napplet/nap@0.27.2

## 0.26.4

### Patch Changes

- 8953eed: Add a host-injectable NIP-5D runtime prelude surface with an explicit
  NAP domain allowlist and a bundled browser IIFE artifact for shell `srcdoc`
  injection.

## 0.26.3

### Patch Changes

- Updated dependencies [82e50c2]
  - @napplet/nap@0.27.1

## 0.26.2

### Patch Changes

- Updated dependencies [332f785]
  - @napplet/core@0.27.0
  - @napplet/nap@0.27.0

## 0.26.1

### Patch Changes

- Updated dependencies [6ccb056]
  - @napplet/core@0.26.0
  - @napplet/nap@0.26.0

## 0.26.0

### Minor Changes

- 284e100: Add the NAP-COUNT `count` domain with `count.query` /
  `count.query.result` envelope types, `window.napplet.count.query(...)`,
  `@napplet/nap/count` subpaths, SDK exports, and conformance
  validator/reference-shell coverage.

### Patch Changes

- Updated dependencies [284e100]
  - @napplet/core@0.25.0
  - @napplet/nap@0.25.0

## 0.25.0

### Minor Changes

- c711a3e: Add NAP-OUTBOX `outbox.getEvent` support across the runtime API,
  typed NAP helpers, SDK wrappers, injected global, and conformance
  envelope/reference shell.
- ce41387: Add NAP-RESOURCE `resource.info` introspection across the runtime
  API, typed NAP helpers, SDK wrappers, injected global, and conformance
  envelope/reference shell.
- 50b3c1b: Add NAP-UPLOAD `upload.info` introspection across the runtime API,
  typed NAP helpers, SDK wrappers, injected global, and conformance
  envelope/reference shell.

### Patch Changes

- Updated dependencies [c711a3e]
- Updated dependencies [ce41387]
- Updated dependencies [50b3c1b]
  - @napplet/core@0.24.0
  - @napplet/nap@0.24.0

## 0.24.0

### Minor Changes

- 688fb59: Align first-party packages with current NIP-5D runtime injection.

  Runtimes now expose available NAPs by injecting `window.napplet.<domain>`
  properties before napplet code runs. The retired generic shell capability
  surface is removed from active package APIs: no `window.napplet.shell`, no
  `shell.ready` / `shell.init` handshake, and no `@napplet/nap/shell` subpath.

  Conformance now injects the runtime namespace before fixture code and
  validates only NAP domain envelopes. Skills and package guidance now teach
  domain-property presence instead of the retired shell supports API.

### Patch Changes

- Updated dependencies [688fb59]
  - @napplet/core@0.23.0
  - @napplet/nap@0.23.0

## 0.23.1

### Patch Changes

- 0c45563: Guard relay query results so malformed host responses without an
  `events` array resolve to `[]` instead of leaking `undefined` through the
  typed query contract.
- Updated dependencies [0c45563]
  - @napplet/nap@0.22.1

## 0.23.0

### Minor Changes

- 7e0c5bc: Add NAP-DM as a runtime-mediated direct-message capability with typed
  payloads, `@napplet/nap/dm` subpath exports, `window.napplet.dm`, SDK
  wrappers, and conformance validator coverage.

### Patch Changes

- Updated dependencies [7e0c5bc]
  - @napplet/core@0.22.0
  - @napplet/nap@0.22.0

## 0.22.0

### Minor Changes

- b0e0c76: Add the NAP-RESOURCE `resource.bytesMany` bulk byte-fetch surface,
  including wire types, shim and SDK helpers, core global types, and conformance
  coverage.

### Patch Changes

- Updated dependencies [b0e0c76]
  - @napplet/core@0.21.0
  - @napplet/nap@0.21.0

## 0.21.0

### Minor Changes

- c6f8645: Add NAP-BLE package support with core types, `@napplet/nap/ble`
  subpaths, `window.napplet.ble`, SDK helpers, conformance validators, and
  reference-shell responses.

### Patch Changes

- Updated dependencies [c6f8645]
  - @napplet/core@0.20.0
  - @napplet/nap@0.20.0

## 0.20.0

### Minor Changes

- 61431b7: Add NAP-COMMON common social actions.

  The new `common` domain exposes shell-mediated public NIP-19 encode/decode,
  profile lookup, follows, follow/unfollow, reactions, and reports. The shell
  owns identity, consent, event construction, signing, publishing, relay access,
  and NIP-19 handling.

- 086f36e: Implement the draft NAP-LISTS surface from napplet/naps#68.

  Adds the `lists` domain to `NapDomain`/`NAP_DOMAINS`, exposes
  `window.napplet.lists.supported/add/remove`, publishes the
  `@napplet/nap/lists` subpaths, re-exports SDK helpers and types, and teaches
  the conformance envelope validator/reference shell about the `lists.*` wire
  messages.

### Patch Changes

- Updated dependencies [61431b7]
- Updated dependencies [086f36e]
  - @napplet/core@0.19.0
  - @napplet/nap@0.19.0

## 0.19.0

### Minor Changes

- 5cb3187: Add NAP-WEBRTC package support with core types, `@napplet/nap/webrtc`
  subpaths, `window.napplet.webrtc`, SDK helpers, conformance validators, and
  reference-shell responses.

### Patch Changes

- Updated dependencies [5cb3187]
  - @napplet/core@0.18.0
  - @napplet/nap@0.18.0

## 0.18.0

### Minor Changes

- 51b2ff1: Align NAP-INTENT availability with manifest-derived contracts from
  `napplet/naps` PR #55. Intent candidates now expose required `contracts`
  records, and the Vite plugin emits one archetype manifest tag per protocol
  with optional per-protocol `kind:<number>` constraints.

### Patch Changes

- ef8ad6b: Add the NAP-LINK shell-mediated link opening surface, including core
  types, `@napplet/nap/link` subpaths, `window.napplet.link`, SDK helpers, and
  conformance/reference-shell support.
- Updated dependencies [51b2ff1]
- Updated dependencies [ef8ad6b]
  - @napplet/core@0.17.0
  - @napplet/nap@0.17.0

## 0.17.0

### Minor Changes

- 488ca0a: Add the NAP-SERIAL package surface.

  This adds the `serial` NAP domain to core capability typing, exposes
  `@napplet/nap/serial` types/shim/sdk/barrel subpaths, installs
  `window.napplet.serial` through `@napplet/shim`, re-exports serial helpers
  from `@napplet/sdk`, and teaches conformance validation/reference-shell
  handling about `serial.open`, `serial.write`, `serial.close`, and
  `serial.event`.

### Patch Changes

- Updated dependencies [488ca0a]
  - @napplet/core@0.16.0
  - @napplet/nap@0.16.0

## 0.16.0

### Minor Changes

- 49b4660: Make the iframe boundary clone-safe so framework reactive values no
  longer fail silently.

  Every NAP shim crosses the napplet ⇄ shell boundary by structured-cloning a
  JSON envelope through `postMessage`. Framework reactive values — Svelte 5
  `$state`, Vue `reactive`, Solid stores — are `Proxy` objects that aren't
  structured-cloneable, so `postMessage` threw a `DataCloneError` that got
  silently swallowed in async paths; the envelope simply never crossed
  (napplet/web#67).

  - **`@napplet/core`** adds `sendEnvelope`, `toCloneableSnapshot`,
    `setCloneMode`, `getCloneMode`, `clearCloneWarnings`, and the `CloneMode` /
    `PostMessageTarget` types. The default `'auto'` mode posts as-is and, only
    on a `DataCloneError`, snapshots the envelope (stripping reactive proxies
    while preserving binary, `Date`, `Map`, `Set`, and cycles) and retries —
    warning once. `'strict'` throws a loud, actionable, synchronous error
    instead; `'snapshot'` normalizes eagerly.
  - **`@napplet/nap`** and **`@napplet/shim`** now post every envelope through
    this boundary instead of calling `window.parent.postMessage(msg, '*')`
    directly.

  These are SDK plumbing only — the bytes placed on the wire are identical plain
  envelopes, so no NAP/protocol surface changes.

### Patch Changes

- Updated dependencies [49b4660]
  - @napplet/core@0.15.0
  - @napplet/nap@0.15.0

## 0.15.0

### Minor Changes

- 6dcb2ac: Retire the residual NAP-CLASS `class` field from NAP-SHELL (AGENTS.md
  rule 8: a deferred NAP's surface must not outlive the NAP). The opaque `class`
  integer was re-homed into NAP-SHELL's `shell.init` environment during the
  NAP-CLASS defer, but canonical NAP-SHELL carries no class field. The
  `shell.init` wire shape is now `{ capabilities, services }`.

  **BREAKING CHANGE:**

  - `shell.init` no longer carries `class`.
  - `ShellEnvironment`, `ShellInitMessage`, and `NappletShell` no longer have a
    `class` field (`@napplet/core`).
  - `window.napplet.shell.class` is removed (`@napplet/shim`).
  - `@napplet/nap/shell` no longer exports `shellClass()`.
  - The conformance reference shell emits a class-free `shell.init` and its
    `createReferenceShell` no longer accepts a `class` option
    (`@napplet/conformance`).

### Patch Changes

- Updated dependencies [6dcb2ac]
  - @napplet/core@0.14.0
  - @napplet/nap@0.14.0

## 0.14.0

### Minor Changes

- 6c99508: Add per-instance storage scope (NAP-STORAGE,
  [github.com/napplet/naps](https://github.com/napplet/naps)). Resolves #57.

  - Storage request messages (`storage.get`/`set`/`remove`/`keys`) gain an
    optional `scope?: 'shared' | 'instance'` field; `"shared"` is the default.
    Result messages are unchanged (no `scope`).
  - New `window.napplet.storage.instance.*` surface
    (`getItem`/`setItem`/`removeItem`/`keys`) — sugar that sets
    `scope: "instance"` on the wire. Mirrored on `@napplet/sdk`'s
    `storage.instance.*` and as `storageInstance*` helpers in
    `@napplet/nap/storage` / `@napplet/sdk`. New `NappletInstanceStorage` type
    and `StorageScope` type exported.
  - Fully backward compatible: top-level (shared) storage calls emit **no**
    `scope` field, so they remain byte-identical on the wire to prior versions.

### Patch Changes

- Updated dependencies [6c99508]
  - @napplet/core@0.13.0
  - @napplet/nap@0.13.0

## 0.13.0

### Minor Changes

- b75880f: Align the SDK to the updated NAPs track
  ([github.com/napplet/naps](https://github.com/napplet/naps)).

  - **Defer NAP-CLASS and NAP-CONNECT.** Both are now inactive on the track, so
    the `class` and `connect` domains are removed from the active surface:
    `NAP_DOMAINS`/`NapDomain`, `window.napplet.class` /
    `window.napplet.connect`, the `@napplet/nap/class` + `@napplet/nap/connect`
    subpaths, the shim installers + sdk re-exports, the conformance
    validators/checks (incl. `manifest/connect-origins`), and the
    `@napplet/vite-plugin` `connect` option, manifest `connect` tags, and
    `napplet-connect-requires` meta. `NAP_DOMAINS` now has 14 entries.
  - **Implement NAP-SHELL** (mandatory, foundational). The `shell.ready` →
    `shell.init` bootstrap handshake is now a published NAP. `shell.init`
    carries `{ capabilities: { domains, protocols }, services, class }`.
    `window.napplet.shell` gains `services`, `class` (opaque integer),
    `ready(): Promise<ShellEnvironment>`, and `onReady(handler)` alongside
    `supports(domain, protocol?)`. A new `@napplet/nap/shell` subpath ships the
    NAP-SHELL types. The conformance engine recognizes
    `shell.ready`/`shell.init` as the foundational `shell` domain (dropping the
    previous special-case) and cites NAP-SHELL in its boot/degradation checks.

  BREAKING CHANGE: removes `window.napplet.class` / `window.napplet.connect`,
  the `@napplet/nap/class` and `@napplet/nap/connect` subpaths, and the
  `@napplet/vite-plugin` `connect` option; migrates the `shell.init`
  capabilities shape from `{ naps, sandbox }` to `{ domains, protocols }`.

### Patch Changes

- Updated dependencies [b75880f]
  - @napplet/core@0.12.0
  - @napplet/nap@0.12.0

## 0.12.0

### Minor Changes

- 2119604: Add a runtime guard that fails loudly when a napplet is loaded
  outside a napplet runtime. Importing `@napplet/shim` now detects when no
  runtime is present — the napplet is a top-level page, or is embedded in a
  frame that never answers the `shell.ready` → `shell.init` handshake — and
  renders an explanatory modal instead of silently failing. This makes the
  common confusing case legible: a napplet opened directly from a NIP-5A nsite
  gateway can't work, because there's no shell to proxy Nostr access over
  postMessage (NIP-5D).

  The modal explains why nothing loaded and links to a runtime directory
  (`napplet.run`), the reference runtime (`github.com/kehto/web`), and the
  NIP-5D specification. It is style-isolated in a shadow root so the napplet's
  own CSS can't distort it.

  Local standalone development can opt out via
  `window.__NAPPLET_ALLOW_STANDALONE__ = true` (set before the shim loads) or a
  `<meta name="napplet-allow-standalone">` tag in the document head.

## 0.11.0

### Minor Changes

- 65b7ef1: Add the NAP-THEME shim and SDK so napplets can actually read the
  shell theme.

  `theme` previously shipped types only — it defined the `theme.get` /
  `theme.get.result` / `theme.changed` wire protocol but no runtime, so a
  napplet had no way to fetch the theme through `window.napplet`. It now mirrors
  the read-only `identity` NAP:

  - `window.napplet.theme.get()` resolves the current `Theme` (colors, optional
    fonts, background media, and title).
  - `window.napplet.theme.onChanged(handler)` fires on shell-pushed
    `theme.changed` updates.
  - New entry points `@napplet/nap/theme/shim` and `@napplet/nap/theme/sdk`,
    plus `themeGet` / `themeOnChanged` / `installThemeShim` re-exported from
    `@napplet/sdk`, and `theme` added to the `NappletGlobal` type in
    `@napplet/core`.

### Patch Changes

- Updated dependencies [65b7ef1]
  - @napplet/core@0.11.0
  - @napplet/nap@0.11.0

## 0.10.0

### Minor Changes

- 731473e: Add NAP-INTENT, archetype intent dispatch. Napplets can now invoke
  another napplet by its role (archetype) through `window.napplet.intent`
  (`invoke`, `open`, `available`, `handlers`, `onChanged`) without addressing it
  directly. The shell resolves the archetype to an installed napplet (honoring
  the user's default-handler preference), creates or focuses its window, and
  delivers the payload using the named NAP-N protocol. Routing (`archetype`) and
  payload format (`protocol`) are orthogonal; the shell owns resolution, default
  handling, window lifecycle, and the cross-napplet trust boundary.

  - `@napplet/core`: `intent` domain added to `NapDomain`/`NAP_DOMAINS`,
    `intent` surface added to `NappletGlobal`, plus the intent value types.
  - `@napplet/nap`: new `@napplet/nap/intent` domain (types/shim/sdk subpaths)
    with request/response correlation and an availability-change listener.
  - `@napplet/shim`: mounts `window.napplet.intent` and routes `intent.*`
    envelopes.
  - `@napplet/sdk`: `intent` namespace, `intent*` helpers, and INTENT type
    re-exports.

### Patch Changes

- Updated dependencies [731473e]
  - @napplet/core@0.10.0
  - @napplet/nap@0.10.0

## 0.9.0

### Minor Changes

- 2124d9d: Add NAP-UPLOAD, shell-mediated file/blob upload. Napplets can now
  upload bytes through `window.napplet.upload` (`upload`, `status`, `onStatus`)
  while the runtime selects the storage server, signs the rail authorization
  (NIP-98 for NIP-96, kind 24242 for Blossom), performs the HTTP upload, and
  returns a stable URL plus NIP-94 integrity metadata. Napplets never receive
  signing keys, server credentials, or direct network access.

  - `@napplet/core`: `upload` domain added to `NapDomain`/`NAP_DOMAINS`,
    `upload` surface added to `NappletGlobal`, plus the upload value types.
  - `@napplet/nap`: new `@napplet/nap/upload` domain (types/shim/sdk subpaths)
    with request/response correlation and a status-push listener.
  - `@napplet/shim`: mounts `window.napplet.upload` and routes `upload.*`
    envelopes.
  - `@napplet/sdk`: `upload` namespace, `upload*` helpers, and UPLOAD type
    re-exports.

### Patch Changes

- Updated dependencies [2124d9d]
  - @napplet/core@0.9.0
  - @napplet/nap@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [44c92ca]
  - @napplet/nap@0.8.1

## 0.8.0

### Minor Changes

- 026a8d3: Add NAP-CVM, the native ContextVM bridge. Napplets can now discover
  ContextVM servers and run MCP operations (`tools/list`, `tools/call`,
  `resources/list`, `resources/read`) over Nostr through the shell via
  `window.napplet.cvm`, while the runtime owns all ContextVM transport — relay
  routing, signing, encryption, JSON-RPC correlation, initialization, policy,
  and optional payment prompts.

  - `@napplet/core`: `cvm` domain added to `NapDomain`/`NAP_DOMAINS`, `cvm`
    surface added to `NappletGlobal`, plus MCP and ContextVM value types.
  - `@napplet/nap`: new `@napplet/nap/cvm` domain (types/shim/sdk subpaths).
  - `@napplet/shim`: mounts `window.napplet.cvm` and routes `cvm.*` envelopes.
  - `@napplet/sdk`: `cvm` namespace, `cvm*` helpers, and CVM type re-exports.

- f371581: Add NAP-OUTBOX, outbox-aware relay routing. Napplets can now query,
  subscribe, publish, and resolve relay plans through `window.napplet.outbox`
  while the runtime owns relay discovery, NIP-65 routing, fallback,
  deduplication, signature validation, and publish fanout.

  - `@napplet/core`: `outbox` domain added to `NapDomain`/`NAP_DOMAINS`,
    `outbox` surface added to `NappletGlobal`, plus the outbox value types.
  - `@napplet/nap`: new `@napplet/nap/outbox` domain (types/shim/sdk subpaths)
    with request/response correlation and an event-emitter subscription handle.
  - `@napplet/shim`: mounts `window.napplet.outbox` and routes `outbox.*`
    envelopes.
  - `@napplet/sdk`: `outbox` namespace, `outbox*` helpers, and OUTBOX type
    re-exports.

### Patch Changes

- Updated dependencies [026a8d3]
- Updated dependencies [f371581]
  - @napplet/core@0.8.0
  - @napplet/nap@0.8.0

## 0.7.0

### Minor Changes

- Rename the inter-napplet communication surface from NAP-IFC to NAP-INC.

  The canonical domain, capability, runtime namespace, wire messages, and
  TypeScript names are now `inc`, `nap:inc`, `window.napplet.inc`, `inc.*`, and
  `Inc*`. `@napplet/nap` keeps deprecated `ifc` subpaths as thin wrappers over
  the INC implementation, and `@napplet/sdk` keeps deprecated `ifc` aliases for
  downstream migration.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.7.0
  - @napplet/nap@0.7.0

## 0.6.0

### Minor Changes

- Rename the public package and protocol surface to NAP terminology, including
  `@napplet/nap`, `packages/nap`, `registerNap`, `nap:*`, and `NAP-*`
  identifiers.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.6.0
  - @napplet/nap@0.6.0

## 0.5.0

### Minor Changes

- Align media APIs with ownership-aware NAP-MEDIA sessions.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.5.0
  - @napplet/nap@0.5.0

## 0.4.0

### Minor Changes

- Align the package APIs with read-only NAP-IDENTITY: add `identity.changed` /
  `identity.onChanged`, make `getPublicKey()` represent signed-out state with
  `""`, remove the old identity decrypt surface and rumor types, and normalize
  shell support names around canonical `nap:` / `NAP-NN` identifiers.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.4.0
  - @napplet/nap@0.4.0

## 0.3.1

### Patch Changes

- Ship the cleanup milestone's scanner, type-boundary, and dependency hygiene
  changes across the changed runtime packages.
- Updated dependencies
  - @napplet/core@0.3.1
  - @napplet/nap@0.3.1

## 0.3.0

### Minor Changes

- 3d22a10: v0.29.0 — NAP-CONNECT + Shell as CSP Authority. Shifts strict CSP
  emission from the vite-plugin (build time) to the host shell (runtime) for
  every napplet, and introduces two new NAPs: NAP-CLASS (shell-authoritative
  abstract security posture via `class.assigned` wire) and NAP-CONNECT
  (user-gated direct network access declared via `connect` manifest tags).

  **Breaking surface (migration required):**

  - `@napplet/vite-plugin` **strictCsp removed from production path**. The
    option is retained as an `@deprecated` accept-but-warn shim for one release
    cycle — the plugin emits one `console.warn` per build per config-resolved if
    a `strictCsp` value is present, and the option is ignored. Production builds
    no longer emit `<meta http-equiv="Content-Security-Policy">`. The shell is
    now the sole authority on runtime CSP for every napplet, per
    `specs/SHELL-CLASS-POLICY.md`. The option is scheduled for hard-remove in a
    future milestone (tracked as `REMOVE-STRICTCSP`; originally scheduled for
    v0.30.0 but deferred when v0.30.0 shipped Class-Gated Decrypt instead).
  - `@napplet/vite-plugin` **inline scripts now break the build.** `closeBundle`
    scans `dist/index.html` and throws a diagnostic when any `<script>` element
    lacks a `src` attribute. The shell's baseline CSP is `script-src 'self'`, so
    inline scripts would be blocked at runtime anyway; failing at build time
    surfaces the problem before deployment. The allow-list exempts
    `application/json`, `application/ld+json`, `importmap`, and
    `speculationrules` blocks.
  - `@napplet/core` **perm:strict-csp is now @deprecated** on
    `NamespacedCapability`. The template-literal type still accepts it so
    existing code type-checks; capability advertisement is superseded by
    `nap:connect` + `nap:class` in v0.29.0. Hard-removal tracked as
    `REMOVE-STRICTCSP-CAP`.

  **New surface:**

  - `@napplet/vite-plugin` **`connect?: string[]`** option declares required
    origins. Each origin is validated via the shared `normalizeConnectOrigin()`
    validator from `@napplet/nap/connect`, emitted as a signed
    `["connect", "<origin>"]` manifest tag, and folded into `aggregateHash` via
    a synthetic `connect:origins` entry (lowercase → ASCII-sort → LF-join →
    UTF-8 → SHA-256 → lowercase hex per NAP-CONNECT §Canonical Fold).
    Dev-mode-only `<meta name="napplet-connect-requires">` is injected for
    shell-less `vite serve` previews; the shell-authoritative
    `napplet-connect-granted` meta is NEVER emitted by the plugin.
  - `@napplet/core` **`NapDomain` union gains `'connect'` and `'class'`** (12
    entries in `NAP_DOMAINS`). `NappletGlobal` gains `connect: NappletConnect`
    (mirrors `resource` block) and `class?: number` (optional — undefined until
    `class.assigned` wire arrives or when `nap:class` unsupported).
  - `@napplet/nap/connect` **4-file subpath** (`types` / `shim` / `sdk` /
    `index`). Exports `DOMAIN`, `NappletConnect` interface, pure
    `normalizeConnectOrigin(origin)` validator (shared source-of-truth for
    build-side and shell-side — 21 rule violations enumerated, 28/28 smoke tests
    pass), and `installConnectShim()` which reads
    `<meta name="napplet-connect-granted">` at install time.
  - `@napplet/nap/class` **4-file subpath** (`types` / `shim` / `sdk` /
    `index`). Exports `DOMAIN`, `ClassAssignedMessage` wire type
    (`{ type: 'class.assigned'; id: string; class: number }`),
    `handleClassMessage` dispatcher handler, and `installClassShim()` which
    mounts `window.napplet.class` as a readonly getter.
  - `@napplet/shim` bootstraps both installers; **`window.napplet.connect`**
    defaults to `{granted: false, origins: []}` (never `undefined`);
    **`window.napplet.class`** defaults to `undefined` (never `0` or `null`).
    Central dispatcher routes `class.*` envelopes to the class shim's handler.
  - `@napplet/sdk` adds **`CONNECT_DOMAIN`** + **`installConnectShim`** + the
    `connect` types namespace, and **`CLASS_DOMAIN`** + **`installClassShim`** +
    the `class` types namespace — parallel to the existing `resource`
    re-exports.

  **Guidance:**

  - Default to NAP-RESOURCE (`window.napplet.resource.bytes(url)`) for byte
    fetches — it works in every class posture. Reach for NAP-CONNECT only when
    the resource NAP cannot express what you need: `POST`/`PUT`/`PATCH` methods,
    WebSocket, Server-Sent Events, streaming responses, custom request headers,
    long-lived connections, or third-party libraries that call `fetch`/open
    sockets directly.
  - Shells implementing BOTH NAPs MUST maintain the cross-NAP invariant:
    `class === 2` iff `connect.granted === true` at `class.assigned` send time.
    See `specs/SHELL-CLASS-POLICY.md` § Cross-NAP Invariant for the full
    scenario table.
  - Demo napplets remain in the downstream shell repo (Option B carried forward
    from v0.28.0). This SDK ships spec + code only.

  **Migration path from v0.28.0:**

  1. Drop any `strictCsp` option from `vite.config.ts` — the plugin will warn
     once per build if you leave it. (Required when REMOVE-STRICTCSP lands;
     optional through v0.30.0.)
  2. Audit `dist/index.html` for inline `<script>` elements without `src`. Move
     their bodies to external `.js` files imported as modules.
  3. If your napplet needs direct network access, declare origins via the
     plugin's new `connect: string[]` option. See
     `specs/SHELL-CONNECT-POLICY.md` for the shell-deployer preconditions your
     host must satisfy.
  4. Check `shell.supports('nap:class')` and `shell.supports('nap:connect')`
     before reading `window.napplet.class` / `window.napplet.connect` — both
     gracefully degrade (`undefined` / `{granted: false, origins: []}`
     respectively) on non-implementing shells.

- 60c93a0: v0.30.0 — Class-Gated Decrypt Surface. Adds
  `identity.decrypt(event) → Promise<{ rumor, sender }>` on NAP-IDENTITY —
  shell-mediated NIP-04 / direct NIP-44 / NIP-17 gift-wrap auto-detect decrypt
  primitive. Closes the NIP-17 / NIP-59 receive-side gap and gates plaintext
  access shell-side to napplets assigned `class: 1` per NAP-CLASS-1 (strict
  baseline posture, `connect-src 'none'`, zero direct network egress).

  This work was originally written and self-labeled as v0.29.0 on the napplet
  main branch; it has been renumbered to v0.30.0 during a post-merge version
  split to avoid collision with the v0.29.0 NAP-CONNECT + Shell as CSP Authority
  milestone (feat/strict-model, shipped 2026-04-21). This changeset describes
  shipped behavior; the underlying commits already exist in main (Phases 135-138
  of the migrated `.planning/milestones/v0.30.0-phases/` archive).

  **New surface:**

  - `@napplet/core` adds `IdentityDecryptMessage`,
    `IdentityDecryptResultMessage`, `IdentityDecryptErrorMessage` (envelope
    triad), `IdentityDecryptErrorCode` (8-code union: `class-forbidden`,
    `signer-denied`, `signer-unavailable`, `decrypt-failed`, `malformed-wrap`,
    `impersonation`, `unsupported-encryption`, `policy-denied`),
    `Rumor = UnsignedEvent & { id: string }` (nostr-tools canonical),
    `UnsignedEvent` interface, and a `NappletGlobal.identity.decrypt(event)`
    method type. Zero new runtime symbols in the types-only entry point — pure
    type contract.
  - `@napplet/nap/identity` ships the runtime `decrypt()` binding
    (request-correlation by id, reusing existing `pendingRequests`
    infrastructure), the `identity.decrypt.result` / `.error` handler branches
    (added to `handleIdentityMessage` with discriminated-union exhaustiveness
    via `assertNever`), and the bare-name `identityDecrypt(event)` helper.
    Cross-package type-only re-exports of `Rumor` and `UnsignedEvent` so
    `import { type Rumor } from '@napplet/nap/identity'` resolves.
  - `@napplet/shim` mounts `window.napplet.identity.decrypt` via the central
    shim — no new install function; the addition is two surgical edits on
    `packages/shim/src/index.ts` (import block + namespace assembly).
  - `@napplet/sdk` re-exports `identity.decrypt(event)` on the central
    `identity` namespace, the bare-name `identityDecrypt` helper, and 4 new
    identity type re-exports plus `Rumor` + `UnsignedEvent` core type re-exports
    — exactly the v0.28.0 Phase 129 4-surgical-edit pattern.

  **Cross-repo amendments (separate PRs on `napplet/naps`):**

  - `NAP-IDENTITY.md` amended with the `identity.decrypt` envelope triad, full
    conformance table (4 shell MUSTs: class-gating, outer-sig-verify,
    impersonation-check on `seal.pubkey === rumor.pubkey` for NIP-17 flows,
    outer-`created_at` hiding to preserve NIP-59 ±2-day randomization privacy
    floor), 8-code error vocabulary, and Security Considerations subsection.
    Authored on branch `nap-identity-decrypt`.
  - `NAP-CLASS-1.md` amended with SHOULD `report-to` row + MUST
    `(dTag, aggregateHash)` violation-correlation row + Security Considerations
    subsection distinguishing observability from enforcement. Bundled into the
    same PR per CLASS1-03 review-convenience clause.
  - `specs/NIP-5D.md` (in-repo) gains a
    `### NIP-07 Extension Injection Residual` subsection documenting the
    `all_frames: true` content-script injection vector, nonce-based `script-src`
    legacy-injection mitigation (Chromium 144+ `script-src-elem` empirical
    lock), honest `world: 'MAIN'` extension-API residual acknowledgment, and
    `connect-src 'none'` structural mitigation pointing at `identity.decrypt` as
    the spec-legal receive-side decrypt path for NAP-CLASS-1 napplets.

  **Acceptance gates:**

  - `pnpm -r build` + `pnpm -r type-check` exit 0 across all 14 packages.
  - Identity-types-only esbuild tree-shake bundle is 129 bytes and contains zero
    occurrences of the 7 forbidden runtime symbols (decryption gates VER-05).
  - Empirical Chromium 144+ verification: nonce-based `script-src` provably
    blocks legacy `<script>`-tag content-script injection AND fires
    `securitypolicyviolation` with `violatedDirective: 'script-src-elem'` and
    `blockedURI: 'inline'` (4-field report shape captured).
  - `assertNever` exhaustiveness proof captured: deliberate bogus union member
    triggers TS2345 at the `assertNever` call site in `handleIdentityMessage`.

  **Guidance:**

  - `identity.decrypt` is the only spec-legal receive-side decrypt path.
    Napplets MUST NOT call `window.nostr.*` for decrypt — even if a NIP-07
    browser extension injects `window.nostr` into the iframe via a content
    script (architecturally unavoidable per WebExtension spec), shells MUST NOT
    _provide_ `window.nostr` to napplet iframes per NIP-5D §Transport. A shell
    is free to use its own NIP-07 extension internally to fulfill
    signing/encryption duties; what is forbidden is exposing `window.nostr` to
    the napplet.
  - NAP-CLASS-2 napplets (user-approved direct-network posture per NAP-CONNECT)
    cannot decrypt — they receive `class-forbidden` at the shell boundary
    because plaintext could exfiltrate to approved origins with zero shell
    visibility. The class invariant ties plaintext exposure to zero-egress
    posture.

### Patch Changes

- Updated dependencies [066443f]
- Updated dependencies [3d22a10]
- Updated dependencies [60c93a0]
  - @napplet/nap@0.3.0
  - @napplet/core@0.3.0

## 0.2.1

### Patch Changes

- Republish at 0.2.1 to ship resolved workspace dependency versions. The 0.2.0
  tarballs on npm contained unresolved `workspace:*` specs in dependencies,
  breaking installs. This patch bump exists solely to produce
  correctly-assembled tarballs via `pnpm publish -r` (which rewrites
  `workspace:*` → concrete versions at pack time).
- Updated dependencies
  - @napplet/core@0.2.1
  - @napplet/nap-config@0.2.1
  - @napplet/nap-identity@0.2.1
  - @napplet/nap-inc@0.2.1
  - @napplet/nap-keys@0.2.1
  - @napplet/nap-media@0.2.1
  - @napplet/nap-notify@0.2.1
  - @napplet/nap-relay@0.2.1
  - @napplet/nap-storage@0.2.1
