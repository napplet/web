# @napplet/cli

## 0.17.1

### Patch Changes

- 06b27a4: Update applesauce-relay to 7.2.0 and applesauce-signers to 7.3.0 (from 5.2.0) to pick up
  upstream NIP-46 and relay fixes. CLI commands, flags and the exported API are unchanged. One
  behavior is stricter: when pairing by scanning the nostrconnect:// QR, the remote signer's connect
  response must now echo the QR's secret, as NIP-46 asks, so a signer that replies with a bare `ack`
  no longer pairs. Pasting a bunker:// URL works as before.

## 0.17.0

### Minor Changes

- 5ae6900: Add `napplet update` to update official standalone installs in place and print reinstall
  instructions for Deno/JSR installs.

## 0.16.0

### Minor Changes

- 5e11364: Add optional discovery topics, published as `["t", topic]` hashtag tags on manifest
  events. The CLI reads `metadata.topics` from `.napplet/config.yaml`, and `napplet init` accepts a
  repeatable `--topic` flag and asks for topics in the interactive wizard. The Vite plugin accepts a
  `topics` option. Topics are trimmed, lose a leading `#`, are lowercased and deduplicated, and
  empty or multi-word values are rejected.

## 0.15.0

### Minor Changes

- 532e15d: Retire the temporary `--format legacy` deploy output. It signed NIP-5A-style `path` tags,
  a 3-element aggregate `x` tag, a `description` tag and empty `content` under the NIP-5D kinds
  5129/15129/35129, which current NIP-5D §Manifest rejects (one 2-element `x` tag for the single
  `/index.html` artifact, description in `content`). `napplet deploy` and `napplet debug` still
  accept `--format current`; `--format legacy` now fails with a pointer to single-file builds and
  `napplet migrate`, and the interactive format prompt is gone. Breaking library changes: the
  `computeAggregateHash` export is removed, `ManifestFormat` is now only `"current"`,
  `selectManifestFormat(value)` is synchronous and drops its `interactive`/`ask` parameters, and
  `DeployManifestTemplate.aggregateHash` is removed. `napplet migrate` and legacy
  `.nip5a-manifest.json` sidecar input are unchanged.

  Migration: build a single-file `/index.html` and deploy with the default (or `--format current`);
  convert old signed legacy events with `napplet migrate <event.json>`.

## 0.14.6

### Patch Changes

- b16959e: Point the npm `repository` metadata at the public repository,
  `https://github.com/napplet/web`. The previous URL returned 404, so the repository link on npm and
  in tooling that follows package metadata was broken.

## 0.14.5

### Patch Changes

- d92564a: `napplet discover` and `napplet deploy --all` now work from a directory without a
  `.napplet` config, such as a monorepo root. They search subdirectories for napplets that carry
  their own `.napplet/config.yaml`, and deploy runs once per napplet with that napplet's own config.
  `--name` selects napplets by folder name. A bare interactive `napplet deploy` there asks whether
  to search subdirectories (default no) before falling back to guided setup.

## 0.14.4

### Patch Changes

- d68a2df: `napplet paja` now runs the managed `@kehto/cli@0.7.0` (Paja 0.34), which carries Kehto's
  WebRTC egress sweep, the frame-src navigation lock and the opt-in nested-browsing-context lock
  (`--nested-context-lock on|off|auto`).

## 0.14.3

### Patch Changes

- fd715ac: Add the transfer-only draft NAP-TORRENT contract across types, domain helpers, runtime
  injection, SDK, manifest inference, and conformance tooling. Support full v1/v2/hybrid identities,
  bounded verified reads, metadata export, separate file disclosure actions, cancellation,
  revisioned settings, and retention/recovery schemas. Discovery, Nostr event conversion,
  publishing, and comments remain outside the torrent domain. Torrent engines, consent, storage, and
  network policy remain owned by the host runtime.

## 0.14.2

### Patch Changes

- 1d09afc: `napplet deploy` now moves on to the next Blossom auth token when an upload gets HTTP
  502, 503 or 504. A CDN in front of a server can turn an early auth rejection into one of these
  statuses on larger uploads, which used to fail the deploy before the unscoped token was tried.
  Other 5xx responses still fail without a retry.

## 0.14.1

### Patch Changes

- fb5bdaf: Point repository links and the `npx skills add` command at `napplet/web`, the
  repository's current name.
- Updated dependencies [fb5bdaf]
  - @napplet/boilerplate@0.4.2

## 0.14.0

### Minor Changes

- 00d10c8: Add `--proxy <url>` to `deploy`, `init` and `keys connect`, routing Blossom uploads,
  relay publishing, `init` suggestions and remote-signer (NIP-46) relay sessions, including their
  relay information documents, through an `http://`, `https://`, `socks5://` or `socks5h://` proxy.
  Embedded proxy credentials are never printed, the deploy plan names the proxy in use, and other
  commands reject the flag.

### Patch Changes

- 00d10c8: Report a relay that deploy could not connect to as a failed publish. nostr-tools resolves
  unreachable relays with a `connection failure` reason instead of rejecting, which the deploy
  report previously counted as published.

## 0.13.1

### Patch Changes

- ef91524: Deploy the current NIP-5D presentation media and source pins: upload blobs referenced by
  `screenshot` and `preview` tags, publish local files from `metadata.screenshots` and
  `metadata.preview`, pin `metadata.sourceCommit` and `metadata.sourceArchive`, accept `nostr://`
  source overrides, attach the automatically captured deploy screenshot to current manifests as a
  `screenshot` tag, refuse media entries clients would ignore, and prune unusable media during
  `migrate`.

## 0.13.0

### Minor Changes

- 4cc5813: Capture deploy screenshots and publish kind 32267 application metadata by default, with
  `--no-screenshot` and `--no-zapstore` opt-outs. Infer listing metadata from selected builds when
  no Zapstore config exists, and stop adding the undocumented `app` tag to NIP-5D manifests.

### Patch Changes

- 4cc5813: Update packaged archive dependencies and preserve the conformance fallback runtime output
  after moving its source outside the generator function.
- Updated dependencies [4cc5813]
  - @napplet/boilerplate@0.4.1

## 0.12.0

### Minor Changes

- 3192b13: Guide terminal users through missing deployment and application settings, preserve
  existing project configuration, and offer a choice of signing methods. Add `-i` /
  `--non-interactive` across commands and suppress nested prompts in CI, JSON output, and redirected
  sessions. Improve help, display an ASCII banner, add semantic colors and live deployment progress
  with filled block bars, and handle prompt cancellation without leaving the terminal in raw mode.
  Existing JSON and version output remain machine-readable.

## 0.11.0

### Minor Changes

- 847c7be: Attach captured screenshots to optional kind 32267 application image metadata.

## 0.10.1

### Patch Changes

- 0bf5c66: Preserve additional Nostr tags, complete payloads, and repeated values when deploying,
  snapshotting, signing, and migrating manifests. Keep current event content separate from extra
  description tags and interpret historical fields only for legacy input. Cover extensible manifests
  in conformance tests and validate optional source locations against NIP-5D without restricting
  other tag names.

## 0.10.0

### Minor Changes

- dfb3a78: Use comment-preserving YAML for project configuration. Detect legacy JSON before
  config-consuming commands and require migration consent, retaining the original as a backup. Add
  --migrate-config for explicit noninteractive approval and -i / --non-interactive to suppress the
  migration prompt.

## 0.9.2

### Patch Changes

- 6ccf3cb: Add opt-in compile tasks for QuickJS, bundling, minification, dependency pruning, and
  code-cache comparisons, with pnpm aliases for native and cross-platform builds.

  Use QuickJS with dependency pruning for all five standalone release binaries, preserving their
  existing names and runtime permissions.

## 0.9.1

### Patch Changes

- Select the GAMEPAD-capable conformance CLI 0.3.4 and Kehto CLI 0.5.5 in the private runner cache.
  These package versions must be published before this CLI release.

## 0.9.0

### Minor Changes

- Run standalone CLI commands without installed host runtimes, package managers, Git, Kehto, browser
  tooling, or keychain utilities. Browser and Paja commands provision private cached tooling
  automatically; screenshots and conformance share it. Linux browser packs include libraries and
  fonts for x64 and ARM64. Hosts without native keychains use password-encrypted local storage.

  Remote scaffolding downloads GitHub or HTTP(S) ZIP templates without Git. Other Git transports now
  require a local directory or archive URL. The exported CLI `resolveConformanceCommand` helper is
  asynchronous because it may provision private tooling.

### Patch Changes

- Updated dependencies - @napplet/boilerplate@0.4.0

## 0.8.9

### Patch Changes

- Add napplet.run client attribution to current and legacy deployment manifests, snapshots, and
  optional Zapstore application events before signing.

## 0.8.8

### Patch Changes

- Link current deployment manifests to optional Zapstore application metadata using the proposed
  NIP-5D app reference, allowing clients to discover screenshots. Publish application metadata
  before referencing manifests.

## 0.8.7

### Patch Changes

- Pin screenshot and default conformance commands to the tested browser runner so older
  project-local dependencies cannot intercept them. Preserve custom conformance commands.

## 0.8.6

### Patch Changes

- Infer missing NIP-5D source tags from the selected build's Git origin. Add metadata.source to
  override the URL or suppress source publication with false.

## 0.8.5

### Patch Changes

- Capture deploy screenshots without a host URL using an automatic local Kehto Paja preview. Install
  Chromium on first use and retain explicit preview URLs.

## 0.8.4

### Patch Changes

- Add optional Zapstore application metadata publishing with local screenshot uploads, dry-run
  previews, publication failure reporting, the preview screenshot command, and inline capture with
  deploy --screenshot.

## 0.8.3

### Patch Changes

- 2910c4b: Accept queryless convention URIs such as `napplet:note/open` directly in CLI archetype
  input and JSON metadata. Derive the role from the URI, preserve existing object configs and legacy
  CLI input, and correct setup prompts, reports, and documentation.
- Updated dependencies [2910c4b]
  - @napplet/boilerplate@0.3.4

## 0.8.2

### Patch Changes

- f33d9d6: Add `napplet --version`, `napplet -v`, and `napplet version` to report the installed
  package version in JSR and standalone installations.

## 0.8.1

### Patch Changes

- Follow the NAP-INTENT lifecycle and manifest amendments: accept authoritative convention URIs and
  naddr recommendations, expose acceptance results and buffered onDelivery callbacks, and discover
  opaque catalog identifiers with parameter contracts. Restore the optional NAP-SHELL environment
  API independently of other domain calls. Align INC provenance with authenticated endpoint
  identifiers and deliver theme/identity updates only for exposed domains.

  INTENT callers migrate from archetype/request arguments to invoke(uri, options) and open(uri,
  options), from handled/windowId to acceptance, and from candidate dTag to id/contracts. Existing
  IntentOpenOptions and named SDK helpers remain exported with the URI signatures. CLI helper
  extraction preserves existing exports and behavior.

## 0.8.0

### Minor Changes

- b3c8ace: Preserve NIP-5D publishing metadata in the built HTML head before computing its artifact
  hash. Resolve plugin options, author declarations and inferred capabilities consistently; add icon
  byte input while retaining hash-only callers.

  Recover current-format deploy metadata and supported data-URL icon bytes from standalone HTML
  without a sidecar. Upload the same decoded icon bytes, respect explicit deployment overrides and
  event-kind restrictions, and preserve legacy-format behavior. Embedded metadata changes now change
  the built artifact hash.

  Validate configured and recovered Blossom upload destinations before signing manifests or
  uploading, with clear errors for missing values and non-origin URLs.

## 0.7.0

### Minor Changes

- Adopt the current NIP-5D artifact-hash manifest schema for kinds 5129, 15129 and 35129. Writers
  emit one direct artifact `x` hash, description content, required/optional `R`/`O` domains and
  independent `z`/`i` advertisements. Readers verify current events and raw artifact bytes; legacy
  events require migration or older readers.

  CLI deployment defaults to current output and offers temporary explicit legacy serialization. Add
  offline signed-event migration previews without altering source events or publishing. Vite builds
  default to a self-contained artifact; compatibility helper and sidecar names remain available. See
  the event migration guide for package cutoffs, immutable pointers and shell ACL/storage
  implications.

### Patch Changes

- Preserve unknown required domains from plugin sidecars in both current and legacy deployments,
  including trimmed non-empty requirements from legacy sidecars (#223).
- Current deploys fail with the list of built files they would drop instead of silently uploading
  only `/index.html`; `napplet debug` reports manifest template errors in `manifests.error` instead
  of crashing and accepts `--format current|legacy`; a domain listed as both required and optional
  is emitted only as `O`.

## 0.6.0

### Minor Changes

- 976ad05: Remove the `napplet skills` subcommand and the bundled `@napplet/skills` installer. Agent
  skills now live in the repository's `skills/` directory as `napplet-*` skills and install with the
  open skills.sh CLI: `npx skills add napplet/napplet`. `napplet guide`, `napplet init` output, and
  the `napplet create` next-steps point at that command.

### Patch Changes

- Updated dependencies [976ad05]
  - @napplet/boilerplate@0.3.3

## 0.5.2

### Patch Changes

- b17e944: Make standalone release binaries dispatch bundled create and skills package code without
  a runtime Node.js or package-resolver dependency, preserve the JSR CLI's package-runner
  compatibility API, and expose import-safe callable CLI entry points from the maintained packages.
- Updated dependencies [b17e944]
  - @napplet/boilerplate@0.3.2
  - @napplet/skills@0.3.2

## 0.5.1

### Patch Changes

- b3f0007: Accept independent NAP-INTENT archetype roles and payload conventions, and require
  structured invoke results.
- 2e25f92: Write the build manifest template even without a development signing key, and preserve
  `count` requirements during CLI deploys.

## 0.5.0

### Minor Changes

- d201bd0: Add the `fs` NAP domain — shell-mediated virtual filesystem access
  ([NAP-FS](https://github.com/napplet/naps/pull/88)).

  Ships the virtual filesystem operations — `info`, `pickFile`, `pickFiles`, `pickDirectory`,
  `pickSaveFile`, `stat`, `list`, `read`, `write`, `mkdir`, `remove`, `move`, `watch`, `unwatch` —
  plus the runtime-pushed `fs.changed` event, reachable through `window.napplet.fs`,
  `@napplet/nap/fs`, and `@napplet/sdk`. The runtime owns host paths, mounts, backing store,
  normalization, policy, and authorization; the napplet sees only virtual paths.

  Byte transfer uses RFC 4648 standard padded base64 text for `fs.write.data` and
  `FsReadResult.data` on the JSON wire. `FsLimits.maxReadBytes`, `FsLimits.maxWriteBytes`, byte
  range options, and read/write result counts refer to decoded bytes.

## 0.4.0

### Minor Changes

- 7b67562: Align INC and INTENT with their merged canonical contracts.

  INC topic subscriptions now receive one `IncEvent` containing the exact topic, runtime-attested
  sender, and optional payload. The runtime no longer fabricates a Nostr event. INC also exposes the
  symmetric channel API through `channel.open`, `channel.onOpened`, `channel.list`, and
  `channel.broadcast`; channel handles support `emit`, `on`, `onClosed`, and `close`, including
  bounded early-notification replay and terminal close retention.

  INTENT now accepts `invoke(request)` and `open(archetype, payload?, opts?)`, supports
  `behavior.newWindow`, and returns the canonical structured result with required `ok`, `archetype`,
  `action`, and `handled` fields. Remove the unmerged URI invocation, `onDelivery`,
  `intent.deliver`, and acceptance-only result model.

  Archetype metadata now emits only the canonical `["archetype", slug, convention]` shape. Remove
  the draft-only `eventKinds` option and trailing `kind:<number>` fields.

## 0.3.0

### Minor Changes

- dd7b3a7: Adopt the draft PR #89-#91 convention and intent contracts across the public types,
  bindings, runtime injection, manifest tooling, CLI, and reference shell: queryless exact
  identities with URI-to-text-payload transposition at `emit` and `invoke`/`open`, runtime-attested
  sender, immediate acceptance followed by source-independent no-ID target delivery, and optional
  same-tag event-kind discovery metadata.

### Patch Changes

- 4916777: Remove the 13-character upper bound on named napplet `d` tags. Neither NIP-5D nor NIP-5A
  constrains `d` tag length, so `^[a-z0-9-]{1,13}$` was CLI-invented surface that rejected
  spec-conformant napplets — `napplet deploy` now accepts any non-empty `[a-z0-9-]` `d` tag (still
  rejecting trailing `-`), and `napplet deploy
--all` no longer throws on workspace folders with
  names longer than 13 characters.

## 0.2.1

### Patch Changes

- b335c40: Run the default conformance tool through its npm package instead of requiring a global
  `napplet-conformance` executable, and preserve Kehto's managed-command separator when
  `napplet paja` wraps a local app server.

## 0.2.0

### Minor Changes

- 49a8658: Make developer onboarding CLI-first from installation through deployment. The Napplet CLI
  now creates starters, owns deployment metadata, installs agent skills, prints a linked developer
  guide, and ships as checksum-verified standalone binaries. The boilerplate generator no longer
  prompts for deployment metadata, and the bundled skills teach the same ordered workflow as the
  CLI, docs, and web app.

## 0.1.3

### Patch Changes

- faf9763: Improve interactive CLI deploy/init UX with guided init suggestions, hidden Enter-based
  secret prompts, terminal deploy reports with NIP-19 pointers, configured-bunker reconnects, and
  raw `bunker://` signing while preserving JSON output for CI. Root-source deploys now keep local
  control state such as `.napplet/config.json`, hidden files, and `node_modules` out of signed
  manifest content. Relay and Blossom suggestions are now Tab-completion candidates instead of
  numbered selections, and Nostr Connect asks for bunker relays separately from deploy relays with
  `wss://bucket.coracle.social` as the default. Nostr Connect pairing and remote signing now use
  applesauce-signers so QR flows accept the `ack` responses emitted by common bunkers and match
  nsyte behavior. Blossom uploads now keep the BUD-11 scoped base64url token as the first attempt
  but fall back to unscoped and legacy base64 auth for deployed servers that reject otherwise valid
  uploads. Network deploys now treat unavailable redundant Blossom mirrors as warnings and continue
  to relay publication whenever at least one server holds every required blob, while still failing
  when no configured server is complete. Human reports now share the command's success predicate, so
  redundant relay misses are also warnings whenever every manifest reaches another relay.

## 0.1.2

### Patch Changes

- 35a593a: Improve the JSR-facing package overview and README content for CLI, conformance, shim,
  and Vite plugin packages.

## 0.1.1

### Patch Changes

- 954b6bb: Improve JSR score readiness with module docs and explicit public API types.

## 0.1.0

### Minor Changes

- fb434c3: Add a read-only `napplet debug` command for inspecting config, discovery, deploy-plan,
  manifest, and signing readiness state.
- fb434c3: Add native platform key storage providers and `napplet keys store/use/list/delete/doctor`
  command surfaces for interactive/local signing references.
- fb434c3: Sign dry-run root and named manifest templates when a local hex or nsec private key is
  available.
- fb434c3: Build NIP-5A root/named/snapshot deploy manifest templates in dry-run output using
  canonical manifest kind values, path tags, aggregate hashes, and server hints.
- fb434c3: Support nsyte-compatible nbunksec remote signing for CI and stored-key deploy flows.
- fb434c3: Enable local-signer network deploys that upload files to configured Blossom servers and
  publish signed manifest events to configured relays.
- fb434c3: Preserve plugin-emitted `requires` tags when building root, named, and snapshot deploy
  manifests.
- fb434c3: Generate and sign dry-run snapshot manifest templates when local signer pubkeys are
  available.
- fb434c3: Read the built `index.html` at deploy time and emit the NIP-5A single-value
  `["title", …]` and `["description", …]` manifest tags from its plain-HTML `<title>` element and
  `<meta name="description">` element. Values are entity-decoded and trimmed; empty or missing
  values emit no tag, at most one of each is emitted, and the tags propagate to root, named, and
  companion snapshot manifests alongside the existing `requires` passthrough.
- fb434c3: Add the initial Deno CLI package with `.napplet` config initialization, napplet
  discovery, dry-run deploy planning, signing-method classification, and conformance/Paja wrapper
  command surfaces.
- fb434c3: Add `napplet keys connect` NIP-46 remote signer login (nostrconnect QR + bunker://
  paste). It pairs a remote signer, stores the resulting nbunksec in the platform keychain, and
  points `.napplet` signing.keyReference at it.

### Patch Changes

- b7d6561: Expose the CLI entrypoint as a JSR installable subpath and refresh the README with
  installation, quick-start, command, signing, project-layout, and troubleshooting guidance.
- fb434c3: Publish NIP-5D napplet manifest kinds from deploy commands
