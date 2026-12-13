# @napplet/conformance-cli

## 0.7.10

### Patch Changes

- Updated dependencies [d377b3e]
  - @napplet/nap@0.46.0
  - @napplet/shim@0.44.0
  - @napplet/conformance@0.33.0

## 0.7.9

### Patch Changes

- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
- Updated dependencies [0fc9208]
  - @napplet/core@0.46.0
  - @napplet/nap@0.45.1
  - @napplet/shim@0.43.1
  - @napplet/conformance@0.32.1

## 0.7.8

### Patch Changes

- Updated dependencies [56205ad]
  - @napplet/nap@0.45.0
  - @napplet/shim@0.43.0
  - @napplet/conformance@0.32.0

## 0.7.7

### Patch Changes

- Updated dependencies [0d9a9fa]
  - @napplet/core@0.45.0
  - @napplet/nap@0.44.0
  - @napplet/shim@0.42.0
  - @napplet/conformance@0.31.0

## 0.7.6

### Patch Changes

- Updated dependencies [534b9ca]
  - @napplet/shim@0.41.1

## 0.7.5

### Patch Changes

- Updated dependencies [4f7798d]
  - @napplet/core@0.44.0
  - @napplet/nap@0.43.0
  - @napplet/shim@0.41.0
  - @napplet/conformance@0.30.0

## 0.7.4

### Patch Changes

- b16959e: Point the npm `repository` metadata at the public repository,
  `https://github.com/napplet/web`. The previous URL returned 404, so the
  repository link on npm and in tooling that follows package metadata was
  broken.
- Updated dependencies [b16959e]
  - @napplet/conformance@0.29.1
  - @napplet/core@0.43.1
  - @napplet/nap@0.42.1
  - @napplet/shim@0.40.1

## 0.7.3

### Patch Changes

- Updated dependencies [645fc4a]
- Updated dependencies [91a044f]
- Updated dependencies [df6095f]
  - @napplet/nap@0.42.0
  - @napplet/core@0.43.0
  - @napplet/shim@0.40.0
  - @napplet/conformance@0.29.0

## 0.7.2

### Patch Changes

- Updated dependencies
  - @napplet/core@0.42.0
  - @napplet/nap@0.41.0
  - @napplet/shim@0.39.0
  - @napplet/conformance@0.28.1

## 0.7.1

### Patch Changes

- Updated dependencies [c956b0f]
  - @napplet/core@0.41.0
  - @napplet/nap@0.40.0
  - @napplet/conformance@0.28.0
  - @napplet/shim@0.38.1

## 0.7.0

### Minor Changes

- d98eb5e: Make `@kehto/paja` an optional peer dependency, loaded only for local
  `screenshot` previews. Installing the CLI no longer pulls in a second, older
  `@napplet/core` / `@napplet/nap` generation through Paja 0.21.x. Local
  directory previews now need a compatible `@kehto/paja` installed next to the
  CLI and fail with an install hint when it's missing;
  `screenshot <preview-url>` and conformance runs are unchanged.

## 0.6.3

### Patch Changes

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
- Updated dependencies [6039389]
- Updated dependencies [926959f]
- Updated dependencies [cc27254]
- Updated dependencies [fd715ac]
  - @napplet/core@0.40.0
  - @napplet/nap@0.39.0
  - @napplet/shim@0.38.0
  - @napplet/conformance@0.27.0

## 0.6.2

### Patch Changes

- ad26f5b: Add support for the proposed NAP-BLOSSOM domain: typed blob
  operations, ordered BUD-03 server-list helpers, local BUD-10 URI helpers,
  optional runtime injection and SDK subpath exports. Conformance validates
  Blossom request envelopes and provides deterministic unavailable responses
  without network or signing access. Vite requirement inference recognizes
  Blossom imports while preserving explicit optional declarations.
- Updated dependencies [ad26f5b]
  - @napplet/core@0.39.0
  - @napplet/nap@0.38.0
  - @napplet/shim@0.37.0
  - @napplet/conformance@0.26.0

## 0.6.1

### Patch Changes

- a975c13: The reference shell now answers a malformed but correlated NAP-LLM
  request with its `.result` carrying an `invalid-request` error, instead of
  silently discarding it. Uncorrelated envelopes, napplet-emitted results, and
  ungranted domains are still discarded.
- Updated dependencies [a975c13]
  - @napplet/conformance@0.25.1

## 0.6.0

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
  - @napplet/shim@0.36.0
  - @napplet/conformance@0.25.0

## 0.5.0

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
  - @napplet/shim@0.35.0
  - @napplet/conformance@0.24.0

## 0.4.3

### Patch Changes

- Add optional NAP maturity policy to the reference host, applying the same
  resolved domain set to runtime injection and dispatch. Preserve normal
  conformance coverage and explicit allowlist compatibility. Mirror the policy
  in the conformance CLI browser-host configuration.
- Updated dependencies
  - @napplet/conformance@0.23.0
  - @napplet/core@0.36.0
  - @napplet/shim@0.34.0
  - @napplet/nap@0.35.1

## 0.4.2

### Patch Changes

- Updated dependencies [932a596]
  - @napplet/conformance@0.22.0

## 0.4.1

### Patch Changes

- Updated dependencies [237c681]
  - @napplet/core@0.35.0
  - @napplet/nap@0.35.0
  - @napplet/shim@0.33.0
  - @napplet/conformance@0.21.0

## 0.4.0

### Minor Changes

- b94e6ab: Use maintained runtime bindings in the reference CLI and web host,
  observe namespace installation independently from subject failures, and avoid
  initial blank-frame load races. Custom browser hosts can supply runtime source
  and an already loaded HTML snapshot; the embedded fallback advertises only its
  implemented RESOURCE/GAMEPAD bindings.

  Add headless `--manifest` input with signed-event and exact raw artifact
  verification before execution. Run manifest checks against the verified event,
  reuse its HTML snapshot in both boots, and report the actual debug sandbox
  setting.

### Patch Changes

- Updated dependencies [b94e6ab]
  - @napplet/conformance@0.20.3

## 0.3.4

### Patch Changes

- Require Paja 0.21.x, whose published peer range supports core/NAP 0.34.0, and
  update the lockfile to remove the incompatible Paja 0.20.1 resolution.
- Add the proposed NAP-GAMEPAD cached API, types and subpaths, runtime binding,
  envelope validation, conformance injection, and optional manifest-domain
  inference. The coordinated CLI runner follow-up selects these packages after
  publication. Publish Kehto Paja 0.21.0 before the screenshot package release;
  conformance CLI 0.3.4 is included in this package set. Native Gamepad API
  replacement remains deferred pending clarification of the proposal and NIP-5D
  namespace-only injection restriction.
- Updated dependencies
  - @napplet/core@0.34.0
  - @napplet/nap@0.34.0
  - @napplet/conformance@0.20.0

## 0.3.3

### Patch Changes

- Capture deploy screenshots without a host URL using an automatic local Kehto
  Paja preview. Install Chromium on first use and retain explicit preview URLs.

## 0.3.2

### Patch Changes

- Add a screenshot command that captures a napplet iframe from a running preview
  shell, with configurable dimensions and readiness controls and protection
  against overwriting files.

## 0.3.1

### Patch Changes

- Updated dependencies
  - @napplet/conformance@0.19.0

## 0.3.0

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

- Updated dependencies
  - @napplet/conformance@0.18.0

## 0.2.19

### Patch Changes

- Updated dependencies [19e0029]
  - @napplet/conformance@0.17.0

## 0.2.18

### Patch Changes

- Updated dependencies [d201bd0]
- Updated dependencies [d201bd0]
  - @napplet/conformance@0.16.0

## 0.2.17

### Patch Changes

- Updated dependencies [7b67562]
  - @napplet/conformance@0.15.0

## 0.2.16

### Patch Changes

- dd7b3a7: Update shipped generator, conformance CLI, and agent-skill guidance
  for queryless convention identities, optional same-tag event kinds,
  authoritative intent URIs, acceptance-before-delivery, runtime-attested
  sender, and carrier-neutral delivery without a public NAP-INC dependency.
- Updated dependencies [dd7b3a7]
  - @napplet/conformance@0.14.0

## 0.2.15

### Patch Changes

- Updated dependencies [3dbced2]
  - @napplet/conformance@0.13.0

## 0.2.14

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

- Updated dependencies [dd2b0bc]
- Updated dependencies [f63f8af]
  - @napplet/conformance@0.12.3

## 0.2.13

### Patch Changes

- Updated dependencies [6ccb056]
  - @napplet/conformance@0.12.0

## 0.2.12

### Patch Changes

- Updated dependencies [284e100]
  - @napplet/conformance@0.11.0

## 0.2.11

### Patch Changes

- Updated dependencies [c711a3e]
- Updated dependencies [ce41387]
- Updated dependencies [50b3c1b]
  - @napplet/conformance@0.10.0

## 0.2.10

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
  - @napplet/conformance@0.9.1

## 0.2.9

### Patch Changes

- Updated dependencies [7e0c5bc]
  - @napplet/conformance@0.9.0

## 0.2.8

### Patch Changes

- Updated dependencies [b0e0c76]
  - @napplet/conformance@0.8.0

## 0.2.7

### Patch Changes

- Updated dependencies [c6f8645]
  - @napplet/conformance@0.7.0

## 0.2.6

### Patch Changes

- Updated dependencies [61431b7]
- Updated dependencies [086f36e]
  - @napplet/conformance@0.6.0

## 0.2.5

### Patch Changes

- Updated dependencies [5cb3187]
  - @napplet/conformance@0.5.0

## 0.2.4

### Patch Changes

- Updated dependencies [488ca0a]
  - @napplet/conformance@0.4.0

## 0.2.3

### Patch Changes

- Updated dependencies [6dcb2ac]
  - @napplet/conformance@0.3.0

## 0.2.2

### Patch Changes

- Resolve a napplet target to its built `dist/index.html` before a sibling
  source `index.html`.

  `napplet-conformance --ui .` (and `napplet-conformance .`) on a Vite **project
  root** previously served the source `index.html` — a Vite entry referencing
  `/src/*.ts` that cannot execute in the opaque-origin `srcdoc` sandbox —
  instead of the built single-file `dist/index.html`. The live UI runner then
  reported a spurious NON-CONFORMANT (no `napplet-type` meta, `window.napplet`
  never installed, no `shell.ready`) because it was testing the wrong,
  never-booting artifact.

  `resolveNappletDir` now prefers `<target>/dist/index.html` over
  `<target>/index.html`, so pointing the CLI at a project root tests its build
  output. A plain built directory (only `index.html`, no `dist/`) still resolves
  as before, and `--ui . --exec "vite build --watch"` now serves the built
  single-file while running the build in the project root.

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

- Updated dependencies
  - @napplet/conformance@0.2.1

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
  - @napplet/conformance@0.2.0

## 0.1.1

### Patch Changes

- b705d67: Rebuild against `@napplet/conformance@0.1.1`. The CLI bundles the
  engine into `cli.js` (and the host UI bundle), so it must be republished to
  pick up the manifest-parsing fixes (HTML-entity-decoded config schema;
  aggregate-hash check removed). No CLI behavior change of its own.

## 0.1.0

### Minor Changes

- c8d0198: Initial release. Headless `napplet-conformance` runner that drives
  the `@napplet/conformance` engine against a napplet in real Chromium via
  Playwright: serves the built napplet (and the engine bundle) on loopback with
  permissive CORS, boots it into a `sandbox="allow-scripts"` iframe, records
  every emitted envelope, runs a graceful-degradation pass, then prints a
  `pretty`/`json`/`junit` report and exits non-zero on any error-severity
  failure. Wire it up as `test:conformance`. npm-only (Playwright dependency);
  the pure engine ships to both npm and JSR.

### Patch Changes

- Updated dependencies [c8d0198]
  - @napplet/conformance@0.1.0
