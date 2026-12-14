# @napplet/conformance

## 0.33.0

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

## 0.32.1

### Patch Changes

- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
  - @napplet/core@0.46.0

## 0.32.0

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

## 0.31.0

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

## 0.30.0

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

## 0.29.1

### Patch Changes

- b16959e: Point the npm `repository` metadata at the public repository,
  `https://github.com/napplet/web`. The previous URL returned 404, so the
  repository link on npm and in tooling that follows package metadata was
  broken.
- Updated dependencies [b16959e]
  - @napplet/core@0.43.1

## 0.29.0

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

- Updated dependencies [91a044f]
- Updated dependencies [df6095f]
  - @napplet/core@0.43.0

## 0.28.1

### Patch Changes

- Align CVM registry bindings with the selector-based NAP-CVM draft. Pass
  `{ family }` or `{ schemaHash }` to `registry.has`, `describe`, and `call`
  (including named helpers), replacing string-family arguments. Move
  `options.schemaHash` into the selector; `options.server` remains the provider
  pin. Registry entries now require `schemaHashes` and per-tool `schemaHash`,
  with an optional family label. Add the `category` query hint and accept
  selector envelopes in conformance validation. - Updated dependencies -
  @napplet/core@0.42.0

## 0.28.0

### Minor Changes

- c956b0f: Align intent delivery with the revised NAP-INTENT and NAP-NAVIGATION
  drafts, which withdrew delivery identifiers and the nullable shell sender.

  - `IntentDelivery` drops `id`, and `sender` is a required `string` again. A
    shell replay to a selected instance is an ordinary delivery whose `sender`
    is the target's own catalog identifier.
  - `NavigationReport` drops `deliveryId`. A pending revisit settles on the
    first accepted report above the revision the runtime recorded at dispatch,
    matched by value.
  - The `@napplet/nap/intent` binding ignores deliveries without a non-empty
    string `sender`.
  - The conformance reference shell no longer assigns delivery IDs, and rejects
    a report carrying `deliveryId` as `invalid`. `deliverIntent` replays with
    the endpoint's own catalog identifier, `retryIntent` is removed, and
    `failNavigationDelivery(endpointId, definite?)` no longer takes a delivery
    ID.

### Patch Changes

- Updated dependencies [c956b0f]
  - @napplet/core@0.41.0

## 0.27.0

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

## 0.26.0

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

## 0.25.1

### Patch Changes

- a975c13: The reference shell now answers a malformed but correlated NAP-LLM
  request with its `.result` carrying an `invalid-request` error, instead of
  silently discarding it. Uncorrelated envelopes, napplet-emitted results, and
  ungranted domains are still discarded.

## 0.25.0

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

## 0.24.0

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

## 0.23.0

### Minor Changes

- Add optional NAP maturity policy to the reference host, applying the same
  resolved domain set to runtime injection and dispatch. Preserve normal
  conformance coverage and explicit allowlist compatibility. Mirror the policy
  in the conformance CLI browser-host configuration.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.36.0

## 0.22.0

### Minor Changes

- 932a596: `bootAndCollect` now requires `runtimePreludeSource`, the maintained
  `@napplet/shim` prelude IIFE. The hand-written fallback runtime fixture
  (embedded RESOURCE, GAMEPAD, and LLM bindings) is removed, so the harness
  installs exactly the bindings the maintained runtime provides for the explicit
  domain allowlist and never ships a second copy of any NAP binding.

## 0.21.0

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

## 0.20.5

### Patch Changes

- ef91524: Validate the current NIP-5D manifest additions: parse `screenshot`
  and `preview` tags with NIP-92 `key value` fields and surface the
  specification's ignore rules as the advisory `manifest/media-usable` check,
  validate `source-commit` and `source-archive`, accept NIP-34 `nostr://` source
  locations, and export `parsePresentationMedia()` for shells.

## 0.20.4

### Patch Changes

- 4cc5813: Update packaged archive dependencies and preserve the conformance
  fallback runtime output after moving its source outside the generator
  function.

## 0.20.3

### Patch Changes

- b94e6ab: Use maintained runtime bindings in the reference CLI and web host,
  observe namespace installation independently from subject failures, and avoid
  initial blank-frame load races. Custom browser hosts can supply runtime source
  and an already loaded HTML snapshot; the embedded fallback advertises only its
  implemented RESOURCE/GAMEPAD bindings.

  Add headless `--manifest` input with signed-event and exact raw artifact
  verification before execution. Run manifest checks against the verified event,
  reuse its HTML snapshot in both boots, and report the actual debug sandbox
  setting.

## 0.20.2

### Patch Changes

- 0bf5c66: Preserve additional Nostr tags, complete payloads, and repeated
  values when deploying, snapshotting, signing, and migrating manifests. Keep
  current event content separate from extra description tags and interpret
  historical fields only for legacy input. Cover extensible manifests in
  conformance tests and validate optional source locations against NIP-5D
  without restricting other tag names.

## 0.20.1

### Patch Changes

- 8e3ec4e: Move `@napplet/nap` from runtime dependencies to devDependencies. The
  envelope drift guard reads NAP sources from the workspace checkout, so the
  development dependency preserves Turbo cache invalidation for NAP-only
  changes. Nothing in the published package imports `@napplet/nap`.

## 0.20.0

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

## 0.19.0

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

- Validate the optional `handler`, `behavior`, and `handlerHint` fields of
  `intent.invoke` requests: `handlerHint.address` must be a `35129:<pubkey>:<d>`
  coordinate and `relays` an array of strings.

### Patch Changes

- Updated dependencies
  - @napplet/core@0.33.0
  - @napplet/nap@0.33.0

## 0.18.0

### Minor Changes

- Adopt the current NIP-5D artifact-hash manifest schema for kinds 5129, 15129
  and 35129. Writers emit one direct artifact `x` hash, description content,
  required/optional `R`/`O` domains and independent `z`/`i` advertisements.
  Readers verify current events and raw artifact bytes; legacy events require
  migration or older readers.

  CLI deployment defaults to current output and offers temporary explicit legacy
  serialization. Add offline signed-event migration previews without altering
  source events or publishing. Vite builds default to a self-contained artifact;
  compatibility helper and sidecar names remain available. See the event
  migration guide for package cutoffs, immutable pointers and shell ACL/storage
  implications.

### Patch Changes

- Report domains outside the toolchain registry through the advisory
  `manifest/requires-known` check for current `R`/`O` tags; warnings never fail
  a run (#223). Prefixed, whitespace-separated, and `domain.action` values still
  fail the bare-domain check. No lowercase-only naming restriction is imposed
  beyond the live NIP-5D contract.

## 0.17.0

### Minor Changes

- 19e0029: Adopt the NAP-RESOURCE server-hint amendment: `bytes` carries
  optional advisory Blossom `servers`, `bytesMany` accepts per-resource request
  objects, `ResourceInfo` exposes optional `maxServers`, and conformance emits
  the amended envelopes.

### Patch Changes

- Updated dependencies [19e0029]
  - @napplet/core@0.32.0
  - @napplet/nap@0.32.0

## 0.16.2

### Patch Changes

- b3f0007: Accept independent NAP-INTENT archetype roles and payload
  conventions, and require structured invoke results.
- Updated dependencies [b3f0007]
  - @napplet/nap@0.31.2

## 0.16.1

### Patch Changes

- 1861f4d: Restore maintainable module boundaries without changing protocol
  behavior.
- Updated dependencies [1861f4d]
  - @napplet/core@0.31.1
  - @napplet/nap@0.31.1

## 0.16.0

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

## 0.15.0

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

## 0.14.0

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

## 0.13.0

### Minor Changes

- 3dbced2: Validate NIP-5D manifest events instead of private HTML manifest
  metadata in the default conformance path. Adds `validateManifestEvent` and
  napplet manifest kind exports while keeping `validateManifest(html)` as an
  HTML-only compatibility wrapper.

## 0.12.6

### Patch Changes

- Updated dependencies [0c76ded]
  - @napplet/core@0.28.0
  - @napplet/nap@0.28.0

## 0.12.5

### Patch Changes

- 35a593a: Improve the JSR-facing package overview and README content for CLI,
  conformance, shim, and Vite plugin packages.

## 0.12.4

### Patch Changes

- 954b6bb: Improve JSR score readiness with module docs and explicit public API
  types.
- Updated dependencies [954b6bb]
  - @napplet/nap@0.27.3

## 0.12.3

### Patch Changes

- dd2b0bc: Harden napplet sandbox authoring and verification.

  - `@napplet/nap` decodes `data:` resource URLs without using browser `fetch`.
  - `@napplet/conformance-cli` flags direct browser network, storage, cookie,
    and external network-loaded asset surfaces in served napplet code.
  - `@napplet/conformance` reports the broader forbidden-surface check
    accurately.
  - `@napplet/skills` moves the sandbox authority contract into the top-level
    authoring flow so generated napplets route bytes, state, relays, signing,
    and links through shell-owned NAPs.

- f63f8af: Align NAP-CVM with the live registry API by adding `cvm.registry.*`
  wire types, helpers, injected runtime surface, and conformance coverage.
- Updated dependencies [e60f8a6]
- Updated dependencies [dd2b0bc]
- Updated dependencies [ae5eecf]
- Updated dependencies [bf246df]
- Updated dependencies [d88d674]
- Updated dependencies [f63f8af]
- Updated dependencies [22d2e45]
  - @napplet/core@0.27.1
  - @napplet/nap@0.27.2

## 0.12.2

### Patch Changes

- 5371643: Expose `resource.bytes` in the conformance reference runtime and
  support deterministic `data:` URL bytes.

## 0.12.1

### Patch Changes

- Updated dependencies [332f785]
  - @napplet/core@0.27.0
  - @napplet/nap@0.27.0

## 0.12.0

### Minor Changes

- 6ccb056: Align relay and outbox read results with the current NAPs track: raw
  read events now use `RelayEventResult` with optional `sidecar.resources` and
  `sidecar.relayHints`, and NAP-OUTBOX no longer defines `outbox.eose`.

### Patch Changes

- Updated dependencies [6ccb056]
  - @napplet/core@0.26.0
  - @napplet/nap@0.26.0

## 0.11.0

### Minor Changes

- 284e100: Add the NAP-COUNT `count` domain with `count.query` /
  `count.query.result` envelope types, `window.napplet.count.query(...)`,
  `@napplet/nap/count` subpaths, SDK exports, and conformance
  validator/reference-shell coverage.

### Patch Changes

- Updated dependencies [284e100]
  - @napplet/core@0.25.0
  - @napplet/nap@0.25.0

## 0.10.0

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

## 0.9.1

### Patch Changes

- 688fb59: Align first-party packages with current NIP-5D runtime injection.

  Runtimes now expose available NAPs by injecting `window.napplet.<domain>`
  properties before napplet code runs. The retired generic shell capability
  surface is removed from active package APIs: no `window.napplet.shell`, no
  `shell.ready` / `shell.init` handshake, and no `@napplet/nap/shell` subpath.

  Conformance now injects the runtime namespace before fixture code and
  validates only NAP domain envelopes. Skills and package guidance now teach
  domain-property presence instead of the retired shell supports API.

- Updated dependencies [688fb59]
  - @napplet/core@0.23.0
  - @napplet/nap@0.23.0

## 0.9.0

### Minor Changes

- 7e0c5bc: Add NAP-DM as a runtime-mediated direct-message capability with typed
  payloads, `@napplet/nap/dm` subpath exports, `window.napplet.dm`, SDK
  wrappers, and conformance validator coverage.

### Patch Changes

- Updated dependencies [7e0c5bc]
  - @napplet/core@0.22.0
  - @napplet/nap@0.22.0

## 0.8.0

### Minor Changes

- b0e0c76: Add the NAP-RESOURCE `resource.bytesMany` bulk byte-fetch surface,
  including wire types, shim and SDK helpers, core global types, and conformance
  coverage.

### Patch Changes

- Updated dependencies [b0e0c76]
  - @napplet/core@0.21.0
  - @napplet/nap@0.21.0

## 0.7.0

### Minor Changes

- c6f8645: Add NAP-BLE package support with core types, `@napplet/nap/ble`
  subpaths, `window.napplet.ble`, SDK helpers, conformance validators, and
  reference-shell responses.

### Patch Changes

- Updated dependencies [c6f8645]
  - @napplet/core@0.20.0
  - @napplet/nap@0.20.0

## 0.6.0

### Minor Changes

- 086f36e: Implement the draft NAP-LISTS surface from napplet/naps#68.

  Adds the `lists` domain to `NapDomain`/`NAP_DOMAINS`, exposes
  `window.napplet.lists.supported/add/remove`, publishes the
  `@napplet/nap/lists` subpaths, re-exports SDK helpers and types, and teaches
  the conformance envelope validator/reference shell about the `lists.*` wire
  messages.

### Patch Changes

- 61431b7: Add NAP-COMMON common social actions.

  The new `common` domain exposes shell-mediated public NIP-19 encode/decode,
  profile lookup, follows, follow/unfollow, reactions, and reports. The shell
  owns identity, consent, event construction, signing, publishing, relay access,
  and NIP-19 handling.

- Updated dependencies [61431b7]
- Updated dependencies [086f36e]
  - @napplet/core@0.19.0
  - @napplet/nap@0.19.0

## 0.5.0

### Minor Changes

- 5cb3187: Add NAP-WEBRTC package support with core types, `@napplet/nap/webrtc`
  subpaths, `window.napplet.webrtc`, SDK helpers, conformance validators, and
  reference-shell responses.

### Patch Changes

- Updated dependencies [5cb3187]
  - @napplet/core@0.18.0
  - @napplet/nap@0.18.0

## 0.4.1

### Patch Changes

- 51b2ff1: Align NAP-INTENT availability with manifest-derived contracts from
  `napplet/naps` PR #55. Intent candidates now expose required `contracts`
  records, and the Vite plugin emits one archetype manifest tag per protocol
  with optional per-protocol `kind:<number>` constraints.
- ef8ad6b: Add the NAP-LINK shell-mediated link opening surface, including core
  types, `@napplet/nap/link` subpaths, `window.napplet.link`, SDK helpers, and
  conformance/reference-shell support.
- Updated dependencies [51b2ff1]
- Updated dependencies [ef8ad6b]
  - @napplet/core@0.17.0
  - @napplet/nap@0.17.0

## 0.4.0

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

## 0.3.1

### Patch Changes

- Updated dependencies [49b4660]
  - @napplet/core@0.15.0
  - @napplet/nap@0.15.0

## 0.3.0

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

## 0.2.2

### Patch Changes

- Updated dependencies [6c99508]
  - @napplet/core@0.13.0
  - @napplet/nap@0.13.0

## 0.2.1

### Patch Changes

- Stop rejecting inline `<script>` — it broke spec-faithful `srcdoc` napplets
  ([napplet/web#53](https://github.com/napplet/web/issues/53)).

  Per NIP-5D a napplet is a single self-contained `/index.html` loaded via
  `iframe.srcdoc` with `sandbox="allow-scripts"` and no `allow-same-origin` (an
  opaque origin). There is no served origin from which to fetch an external
  `<script src>`, so a napplet's executable JS **must** be inline. The toolchain
  was enforcing the opposite under an invented "shell-as-CSP-authority /
  `script-src 'self'`" model that NIP-5D never defines and that was justified by
  NAP-CONNECT/strict-CSP — since deferred from the NAPs track.

  - **`@napplet/vite-plugin`**: removed `assertNoInlineScripts` and its
    unconditional `closeBundle` call. The build no longer aborts on inline
    scripts; `artifactMode: 'single-file'` still folds local script/style assets
    into `index.html` and now preserves any pre-existing inline scripts
    verbatim.
  - **`@napplet/conformance`** (and bundled **`@napplet/conformance-cli`**):
    removed the `manifest/no-inline-scripts` check, the `inline-script` error
    code, and the `findInlineScripts` export. A conformant napplet that carries
    inline JS no longer fails conformance.

## 0.2.0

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

## 0.1.1

### Patch Changes

- 06cfecf: Manifest validator fixes found by dogfooding against a real
  boilerplate build:
  - Decode HTML entities when reading `<meta>` content, so an escaped config
    schema (the build plugin serializes JSON with `&quot;`) parses the same way
    a real `getAttribute('content')` would — previously it failed as "not valid
    JSON".
  - Remove the `napplet-aggregate-hash` check entirely. A napplet cannot contain
    its own aggregate hash, and the tag is not a spec artifact; the shell
    computes the hash from the served files. The catalog drops to 13 checks.

## 0.1.0

### Minor Changes

- c8d0198: Initial release. Framework-agnostic napplet protocol conformance
  engine: hand-written per-NAP runtime envelope validators across all 16 NAP
  domains (drift-guarded against `@napplet/nap` source), a manifest/meta
  validator, a scriptable reference mock shell that records emitted envelopes
  and answers the `shell.ready`→`shell.init` handshake, a browser-safe boot
  harness (`bootAndCollect`), the zero-config conformance check catalog
  (`runConformance`), and `toPretty`/`toJson`/`toJUnit` reporters. Browser-safe
  and dependency-light so it can be reused by both the headless CLI and the web
  runtime.
