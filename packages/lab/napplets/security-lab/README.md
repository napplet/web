# Security Lab (`@napplet/lab-security`)

A [NIP-5D](https://github.com/nostr-protocol/nips/pull/2303) napplet that audits the shell hosting it. It runs a catalogue of probes against the iframe sandbox, the shell-injected Content-Security-Policy, the `window.napplet` namespace, and the NAP domains, and reports each boundary as **pass**, **fail**, **warning**, or **info** with the evidence it saw.

It is meant to be installed into any NIP-5D runtime (Kehto Paja, Hyprgate, your own shell) and read like a conformance report for *the shell*, from the inside. It is the first napplet in [`@napplet/lab`](../../README.md), the monorepo's tooling for probing napplets and shells.

## Reading the table

| Status | Meaning |
| --- | --- |
| pass | The boundary held: a NIP-5D MUST was honoured or a SHOULD was followed. |
| fail | A NIP-5D MUST / MUST NOT was violated. |
| warning | A SHOULD was not followed, or a runtime-mediated path could not be confirmed. |
| info | Observation only: an allowed capability (WebAssembly). |
| skipped | Not applicable here (for example an optional domain the shell does not expose). |

Failures move to the top as results arrive. Rerunning a probe returns it to its catalogue position unless it fails again. Run all keeps its original execution order, and probes the shell cannot run stay at the bottom. Every row names the NIP-5D section it traces to.

By default the table shows only Run, Status, Probe, Observed and Evidence. At 600 pixels or narrower those fields stack so the evidence stays in view, and **Probe guide** opens the level counts and legend. Enabling extra columns restores the full table. The **columns** button in the header opens a panel to show or hide the rest (level, category, expected boundary, spec, expected result, severity, owner, last run). When the shell exposes NAP-STORAGE the choice is saved under `lab.preferences.v1` and restored next time; without that domain it lives for the session only, since browser storage is unavailable in a NIP-5D sandbox.

## Running in any shell

The manifest declares no `R` domains: `identity`, `relay`, `inc`, `storage`, `resource` and `theme` are all `O` tags, because NIP-5D lets a shell reject a napplet whose `R` set it cannot meet, and the lab should load wherever it can. Each probe that needs a NAP domain names it, and the lab reads `window.napplet` at load (NIP-5D §Runtime Domain Availability). A probe whose domains the shell does not expose is never run: it is marked skipped, blurred, and moved to the bottom of the table under **Can't run in this shell**, with the missing domain in its evidence. Everything that tests the sandbox, the CSP and the bootstrap still runs.

## Probe levels

- **Baseline**: browser-enforced boundaries that need no shell cooperation. Opaque origin, srcdoc delivery, referrer, the CSP meta (present and first in head, `connect-src 'none'`, the rest of the baseline, no `'unsafe-eval'`), `eval`/`Function`/dynamic import, storage APIs, direct network (fetch, XHR, WebSocket, EventSource), external subresources, workers, forms, `<base>`, popups, and the NIP-07 global.
- **Runtime mediated**: the injected namespace is the only sanctioned way out. `window.napplet` is present, holds only domain objects, leaks no `MessagePort`, the bootstrap has pinned every `RTC*` global and the six vendor aliases to non-writable, non-configurable `undefined` (`webrtc.removed`), the shell's exposed domains are reported, and the declared domains (identity, relay, inc, storage, resource, theme) round-trip over the NAP port.
- **Safe adversarial**: hostile-looking actions a compliant shell survives. Parent/top traversal, prototype pollution, inert script injection, ambient signer/encrypt/publish lookups, and two prevention batteries for the SHOULDs: `child.prevent` tries eight DOM paths to a frame (`createElement`, `createElementNS`, `innerHTML`, `insertAdjacentHTML`, `createContextualFragment`, `DOMParser`, `createHTMLDocument`, `setHTMLUnsafe`), and `hint.*` tries four ways to put `dns-prefetch`, `preconnect` or `prerender` on a link. Each child is created, measured (`window.length`) and removed in one synchronous task with no NAP traffic, so a shell that only detects children has no event on which to see it; the hint links stay detached and carry no `href`. A path the shell does not block is a warning. `child.none.at.rest` then confirms the lab holds no child.
- **Destructive** probes can end the session. A window-level message after handoff, a forged result envelope, a second `napplet.hello`, and self-navigation to `about:blank` test revocation. Two more probes hold a child browsing context and make a NAP call so the shell can check `length`. Run all checks whether the shell prevents those children without inserting one. The rows show **Prevented** or **Needs manual run**. Each manual run button fires immediately.

### Checking the embedding document

The [NIP-5D Identity and Security Considerations sections](https://github.com/nostr-protocol/nips/pull/2303/files) distinguish the embedding document's `frame-src 'none'` from the CSP injected into the napplet. Even with a `connect-src` grant, the host policy applies before and after the frame's first load. The lab can't read the embedding document's policy from its opaque origin.

The manual `frame.lock.blob` probe tries to navigate its own frame to a local blob. Watch for an enforced `frame-src 'none'` violation on the host. Even a brief red replacement banner means the navigation got through. A blocked navigation can also trigger a second load and revocation in Chromium, so disappearance alone proves nothing about prevention. If the lab survives without a confirmed outcome it reports a warning. Run all never attempts this navigation.

## Development

From the monorepo root (`pnpm install` once):

```bash
pnpm --filter @napplet/lab-security test:unit    # unit tests (vitest, jsdom)
pnpm --filter @napplet/lab-security type-check
pnpm --filter @napplet/lab-security build        # single-file dist/index.html + dist/.nip5a-manifest.json
pnpm --filter @napplet/lab-security paja         # Kehto Paja + Vite dev server on 127.0.0.1:9504
pnpm --filter @napplet/lab-security conformance  # napplet-conformance against dist/
pnpm --filter @napplet/lab-security test:paja    # build, then load dist/ into Paja's runtime-pointer host headlessly
pnpm --filter @napplet/lab-security verify       # type-check + unit tests + build + Paja check
```

`pnpm test:paja` exercises both sides of the first load. A sandboxed `srcdoc` fixture on the Paja host tries to navigate to a loopback endpoint during parsing. The check expects an enforced host CSP violation and zero requests. After load, the built lab's `frame.lock.blob` probe must also produce a host violation. The harness reads Chromium's enforcing policy for either a header or a head meta. It checks revocation separately when the frame disappears.

The harness loads the built artifact in Paja, checks that run all finishes without failures or revocation, then runs the selected destructive probes on fresh loads. It checks the revocation reason, rejects a surviving replacement banner and accepts a prevented child on a live lab. It runs once per Paja nested-context lock mode in `LAB_LOCK_MODES` (default `auto,on`); with the lock on, the `child.prevent` and `hint.*` rows must pass too. Paja applies the lock (frame and hint prevention plus the `length` check) only when it is `on`, or in `auto` when the napplet is granted `dm`, so under `auto` the lab's child probes fail against Paja; that is why they run by default only with the lock on. `LAB_DESTRUCTIVE=<id,id>` chooses the destructive probes for every mode, `LAB_DISABLE_DOMAINS=<domain,domain>` withholds NAP domains from the lab to check the not-runnable section, `LAB_SCREENSHOT_DIR=<dir>` saves screenshots of the table and of each surviving destructive row, and `LAB_HOST_FRAME_LOCK=1` explicitly emulates a host-page `frame-src 'none'` on a Paja release without it. It needs a Playwright Chromium (`npx playwright install chromium`).

In Paja's dev mode (`pnpm paja`, Vite target URL) no CSP is injected, so the CSP rows fail (the meta is a MUST) and network probes read "Denied without CSP". That is Paja's dev-mode policy, not a lab bug; the production path above is the one to trust.

`napplet-conformance` reports `boot/no-forbidden-globals` as a failure for this napplet by design: the lab touches `fetch`, `WebSocket`, `localStorage`, the NIP-07 global and friends precisely to prove they are blocked. Every other check passes; treat that one as expected for this artifact.

## Publishing

`.napplet/config.yaml` holds the publishing settings for the `napplet` CLI (named target `security-lab`, kind `35129`). From this directory, inspect the plan with `napplet debug`, then publish with `napplet deploy` (use `--dry-run` first).

`napplet deploy` captures a store screenshot by loading the artifact in a preview harness that injects no CSP, so a capture taken mid-run shows red rows. Pass `--screenshot-ready-selector '[data-run-state="done"]'` to wait for the full non-destructive run, or `--no-screenshot` to keep the previous image.

Relay hints baked into the published naddr come from `relays:` in the config. Keep only relays that answer; a dead hint can make a runtime's pointer resolution fail before EOSE.

Manifest facts come from `src/lib/manifest.ts`, which both `vite.config.ts` and the "declared O domains the shell exposes" probe read, so the signed manifest and the runtime check cannot drift apart.

## Why window-level messages are off limits

NIP-5D reserves window-level `postMessage` for the single `napplet.hello` handoff. Anything else from the frame is evidence that the verified document was replaced, and the shell MUST revoke. Theme is therefore read through NAP-THEME over the port (`themeGet` / `themeOnChanged` from `@napplet/sdk`), and the unit tests assert that no non-destructive source file posts to `parent`.
