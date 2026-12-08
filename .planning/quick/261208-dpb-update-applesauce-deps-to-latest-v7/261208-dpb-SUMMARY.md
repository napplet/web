---
phase: quick-261208-dpb
plan: 01
status: incomplete
status_reason: "`pnpm -r test:unit` exits 1 on one CLI test (proxy_test.ts 'the proxy lifecycle holds ...'). It fails identically on main with applesauce 5.2.0 under Deno 2.9.8 and the CI pin 2.9.5, so it isn't a regression, but the gate isn't green. aislop is 85/100, the same score and findings as main today, none from applesauce."
subsystem: deps
tags: [applesauce, applesauce-relay, applesauce-signers, nip-46, cli, deno, pnpm]
requires: []
provides:
  - apps/web on applesauce-common 7.1.2, applesauce-core 7.1.3, applesauce-relay 7.2.0
  - "@napplet/cli on applesauce-relay 7.2.0 and applesauce-signers 7.3.0 (from 5.2.0)"
  - a single applesauce-core (7.1.3) in pnpm-lock.yaml
  - patch changeset for @napplet/cli
affects: [cli, web, nip-46, proxy]
tech-stack:
  added: []
  patterns:
    - "v7 Relay.fetchInformationDocument static hook is Promise-based; the CLI assigns and restores it around the shared pool"
    - "v7 RelayPool skips relays only through opt-in liveness sources; the CLI configures none"
key-files:
  created:
    - .changeset/cli-applesauce-v7.md
  modified:
    - apps/web/package.json
    - packages/cli/package.json
    - packages/cli/deno.json
    - packages/cli/src/nostr-connect-pool.ts
    - packages/cli/src/nostr-connect.ts
    - packages/cli/src/remote-signer.ts
    - packages/cli/tests/nostr_connect_test.ts
    - packages/cli/README.md
    - pnpm-lock.yaml
    - deno.lock
key-decisions:
  - "Kept the root deno.lock diff to the 10 lines Deno writes for the applesauce specifiers, rather than a wholesale regeneration: the lock is already stale on main (about 1,000 lines of drift)"
  - "Accepted applesauce-signers 7's NIP-46 secret validation for nostrconnect:// pairing; updated the QR test fixture to echo the secret and added a test that a bare ack is rejected"
  - "Accepted pnpm's re-resolution of the @kehto/* peer set (@napplet/core 0.46.0, @napplet/nap 0.45.1). It follows from the nostr-tools 2.26 dedupe that applesauce-core 7.1 forces, and is deterministic across reinstalls"
requirements-completed: [QUICK-261208-DPB]
duration: ~40min
completed: 2026-12-08
---

# Quick 261208-dpb: Update applesauce dependencies to latest v7 Summary

apps/web moves to the latest applesauce v7 (common 7.1.2, core 7.1.3, relay 7.2.0). @napplet/cli moves from applesauce 5.2.0 to relay 7.2.0 and signers 7.3.0. The CLI change covers the two v7 API breaks, swaps the deprecated names, and adapts to v7's stricter NIP-46 nostrconnect secret check. There's one CLI unit-test failure, and it fails the same way on main.

## Versions

| Consumer | Package | Before | After |
|---|---|---|---|
| apps/web | applesauce-common | ^7.0.0 (7.0.0) | ^7.1.2 (7.1.2) |
| apps/web | applesauce-core | ^7.0.3 (7.0.3) | ^7.1.3 (7.1.3) |
| apps/web | applesauce-relay | ^7.0.0 (7.0.0) | ^7.2.0 (7.2.0) |
| @napplet/cli | applesauce-relay | ^5.2.0 (5.2.0) | ^7.2.0 (7.2.0), package.json and deno.json |
| @napplet/cli | applesauce-signers | ^5.2.0 (5.2.0) | ^7.3.0 (7.3.0), package.json and deno.json |

applesauce-core is now a single 7.1.3 in pnpm-lock.yaml (the CLI's 5.2.0 copy is gone, along with nostr-tools 2.19.4 and the @noble 1.x / @scure 1.x chain).

## CLI migration

- **Break A (NIP-11 hook):** `proxiedInformationDocument` now returns `Promise<RelayInformation | null>`. The rxjs `from`/`Observable` wrapper and the separate `readInformation` helper are removed. It still maps ws to http and wss to https, sends the `Accept: application/nostr+json` header, uses the 10 s `AbortSignal.timeout`, routes through `networkFetch`, and returns null on failure. The JSDoc `@returns` and `@example` are updated. `Relay.fetchInformationDocument` is still assigned in `ensureNostrConnectPool` and restored in `closeNostrConnectPool`. The v7 relay.js still calls the static `Relay.fetchInformationDocument(this.url)`.
- **Break B (offline skipping):** removed the v5 flag line. The pool is created without liveness sources, and the comment explains why.
- **Deprecated names:** parsed bunker pointers are typed as `BunkerURI` (from `applesauce-signers/helpers`) and read `bunkerSecret` in both `nostr-connect.ts` (`awaitPaste`) and `remote-signer.ts` (`createBunkerUrlRemoteSigner`). `awaitScan` reads `signer.connectSecret`. The `RemoteSession.secret` field is unchanged.
- No other `deno check` errors came up, so no extra boundary fixes and no nostr-tools range bump were needed.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | 6d5c2214 | chore(web): update applesauce to latest v7 |
| 2 | c55dd9e6 | chore(cli): update applesauce-relay and applesauce-signers to v7 |
| 3 (docs sync) | 468c8b1b | docs(cli): note the nostrconnect secret echo required for QR pairing |

## Verification output

| Command | Result |
|---|---|
| apps/web node_modules versions | applesauce-common 7.1.2, applesauce-core 7.1.3, applesauce-relay 7.2.0 |
| `pnpm turbo run build --filter=@napplet/web` | PASS (57 pages, 3/3 tasks) |
| `pnpm --filter @napplet/web type-check` | PASS (astro check 0 errors / 0 warnings / 0 hints on 47 files; svelte-check 0 errors on 1468 files) |
| `NODE_OPTIONS=--no-webstorage pnpm --filter @napplet/web test:unit` | PASS (12 files, 100 tests) |
| `deno task --cwd packages/cli check` | PASS |
| `deno test tests/nostr_connect_test.ts` | PASS (9/9, including 3 new tests) |
| `deno task --cwd packages/cli compile:linux-x86_64` | PASS (109,504,424-byte binary) |
| `NAPPLET_TEST_STANDALONE=1 ... deno test --node-modules-dir=none -A packages/cli/tests/standalone_integration_test.ts` | PASS (2/2) |
| `pnpm build` | PASS (13/13 turbo tasks; builds every CLI release target) |
| `pnpm type-check` | PASS (21/21) |
| `NODE_OPTIONS=--no-webstorage pnpm -r --no-bail test:unit` | FAIL, 1 test: CLI 280 passed / 1 failed / 3 ignored. All else green: core 48, vite-plugin 126, nap 456, sdk 16, shim 37, boilerplate 8, conformance 477, conformance-cli 44, apps/conformance 9, apps/web 100, security-lab 63 |
| `pnpm dlx aislop@0.12.0 scan .` | 85/100, identical to main today (ws high; @hono/node-server, astro moderate; @astrojs/svelte low; unused `denoSkipped` in scripts/sync-jsr-versions.mjs). No findings from applesauce |
| `git diff main -- package.json` | empty (packageManager still pnpm@10.8.0) |
| applesauce 5.x in pnpm-lock.yaml | none; one applesauce-core version |
| packages/cli/deno.lock | untouched |

The failing test, verbatim:

```
the proxy lifecycle holds and every Blossom and relay call site goes through HTTP and SOCKS5 proxies, and none connects directly => ./tests/proxy_test.ts:53:6
error: Error: http: {..."http":{"uploaded":true,"published":true,"signerPublished":false,"information":null,"target":["HEAD /2d71...","PUT /upload","relay socket","relay socket","relay socket"],"proxied":["http forward blossom.proxy.test","http forward relay.proxy.test"]},...}
    at assertEquals (tests/assert.ts:3:11)
    at tests/proxy_test.ts:69:5
FAILED | 280 passed | 1 failed | 3 ignored
```

On main (applesauce 5.2.0), the same assertion fails with `signerPublished:false, information:null` and only 2 relay sockets, under both Deno 2.9.8 and Deno 2.9.5. A plain `networkFetch` of the fixture relay's NIP-11 URL through the fixture proxy hits `TimeoutError: The operation was aborted due to timeout` without applesauce involved, so the stall is in the fixture or proxy path. See deferred-items.md.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The QR pairing test modelled a bunker that v7 rejects by design**
- **Found during:** Task 2
- **Issue:** "connectRemoteSigner completes QR flow when bunker replies with ack" timed out on v7. applesauce-signers 7 checks that a nostrconnect:// connect response's `result` equals the client's `connectSecret`; its source comment reads "The secret must be validated to prevent connection spoofing, so 'ack' is not accepted here". That matches NIP-46's secret check. The plan had said to leave this test untouched.
- **Fix:** the fake signer now echoes the secret it reads from the printed nostrconnect:// URI, as scanning the QR would. The test is renamed "... when the signer echoes the connect secret" and also asserts that the stored nbunksec secret equals that QR secret. A new test, "... ignores a QR connect reply that does not echo the connect secret", proves a bare `ack` now times out. The bunker:// paste test is unchanged and passes. The changeset and the CLI README now note this stricter pairing.
- **Files modified:** packages/cli/tests/nostr_connect_test.ts, .changeset/cli-applesauce-v7.md, packages/cli/README.md
- **Commits:** c55dd9e6, 468c8b1b
- **User-visible impact:** a NIP-46 signer that answers a nostrconnect:// QR with `ack` instead of the secret no longer pairs through the QR code. Pasting a bunker:// URL still works.

**2. [Rule 3 - Blocking] The pnpm-lock.yaml diff in Task 1 includes non-applesauce entries**
- **Issue:** applesauce-core 7.1.3 requires nostr-tools ^2.26.0, so the shared nostr-tools moved from 2.25.4 to 2.26.1. That changed the @kehto/* snapshot keys, and pnpm re-resolved kehto's peers: @napplet/core 0.45.0 to 0.46.0, @napplet/nap 0.45.0 to 0.45.1 (both equal to the workspace versions), and the @emnapi/runtime peer path 1.11.3 to 1.11.1. Restoring the lock and reinstalling produced a byte-identical result.
- **Fix:** accepted as a transitive consequence and named in the commit body. No hand edits.
- **Commit:** 6d5c2214

**3. [Rule 3 - Blocking] The root deno.lock can't be cleanly regenerated**
- **Issue:** `deno check`, `test` and `compile` wrote only the specifier and workspace-member changes, so the v7 npm entries are missing and orphan 5.2.0 package entries remain. `deno cache --node-modules-dir=none <cli entrypoints>` pruned 188 unrelated package entries. `deno install --node-modules-dir=none` rewrote about 1,170 lines, and it rewrites about 1,000 lines on main as well, so the lock was already stale.
- **Fix:** kept the minimal 10-line diff Deno wrote (no applesauce ^5 specifier remains, the workspace member is on v7, and no specifier resolves to 5.x). The release compile and the standalone integration test pass with this lock. A wholesale lock refresh is flagged as a follow-up.
- **Commit:** c55dd9e6

**4. [Docs sync] CLI README.** Added one sentence about the QR secret echo, per CLAUDE.md step 4. Commit 468c8b1b.

## TDD Gate Compliance

Task 2 (`tdd="true"`): RED was verified before GREEN. The new and updated tests were run against the HEAD `nostr-connect-pool.ts` and failed type-check (`TS2322` on the Observable-returning hook assignment, `TS2339` on the removed v5 pool flag). They then passed against the migrated source. Per the orchestrator's one-commit-per-task constraint, the RED state wasn't committed separately, so there's no standalone `test(...)` commit.

## Threat Flags

None. No new network endpoints, auth paths or trust-boundary surface. T-dpb-01 (NIP-11 through the proxy): the hook is type-checked against the v7 Promise contract, and the new tests cover restore-on-close and null-on-failure. But the proxy routing integration test that would show end-to-end proxied NIP-11 fails on main as well (see above), so proxied NIP-11 delivery isn't proven end to end in this environment.

## Known Stubs

None.

## Follow-ups (see deferred-items.md)

- Debug the proxy routing test (`tests/fixtures/proxy-routing.ts`): the proxied NIP-11 fetch and the signer publish time out on main too.
- Regenerate the stale root deno.lock in its own chore.
- Delete the orphaned packages/cli/deno.lock, which still pins applesauce 5.2.0.
- The aislop baseline in the plan (98/100, deepmerge-only) is out of date; main is 85/100 today because of ws, @hono/node-server, astro and @astrojs/svelte advisories and an unused variable.
- Not run: the other four release binaries were built by `pnpm build` but not executed (CI's standalone-cli matrix covers them), and no live NIP-46 bunker was used, only the in-memory signer tests.

## Self-Check: PASSED

- FOUND: .changeset/cli-applesauce-v7.md
- FOUND: packages/cli/src/nostr-connect-pool.ts contains `Promise<RelayInformation | null>`
- FOUND: commits 6d5c2214, c55dd9e6, 468c8b1b on chore/applesauce-v7
