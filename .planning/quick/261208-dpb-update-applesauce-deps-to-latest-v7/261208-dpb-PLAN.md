---
phase: quick-261208-dpb
plan: 01
type: execute
wave: 1
depends_on: []
autonomous: true
requirements: [QUICK-261208-DPB]
files_modified:
  # Task 1: apps/web (in-major v7 bump)
  - apps/web/package.json
  - pnpm-lock.yaml
  # Task 2: @napplet/cli (5 -> 7 major bump)
  - packages/cli/package.json
  - packages/cli/deno.json
  - deno.lock
  - packages/cli/src/nostr-connect-pool.ts
  - packages/cli/src/nostr-connect.ts
  - packages/cli/src/remote-signer.ts
  - packages/cli/tests/nostr_connect_test.ts
  - .changeset/cli-applesauce-v7.md
  # Task 3: evidence
  - .planning/quick/261208-dpb-update-applesauce-deps-to-latest-v7/261208-dpb-SUMMARY.md

must_haves:
  truths:
    - "apps/web resolves applesauce-common 7.1.2, applesauce-core 7.1.3 and applesauce-relay 7.2.0 (or newer 7.x), and its type-check, unit tests and build pass"
    - "@napplet/cli declares applesauce-relay ^7.2.0 and applesauce-signers ^7.3.0 in both package.json (npm) and deno.json (JSR/Deno), and neither pnpm-lock.yaml nor the root deno.lock resolves any applesauce 5.x package"
    - "CLI NIP-46 flows (bunker:// paste, nostrconnect:// QR scan, stored nbunksec sessions, shared RelayPool) compile under deno check and pass the CLI unit tests on v7"
    - "With --proxy active, relay NIP-11 information documents are still fetched through the proxy: the Relay.fetchInformationDocument override matches the v7 Promise signature and the original is restored on close"
    - "The linux-x86_64 standalone binary still compiles (quickjs engine, --node-modules-dir=none) and passes the standalone integration test"
    - "A patch changeset for @napplet/cli ships the dependency change; the root package.json (packageManager pnpm@10.8.0) and all non-applesauce dependency ranges are unchanged"
  artifacts:
    - path: "packages/cli/src/nostr-connect-pool.ts"
      provides: "v7-compatible shared RelayPool and proxied NIP-11 fetch"
      contains: "Promise<RelayInformation | null>"
    - path: "packages/cli/deno.json"
      provides: "Deno/JSR import map on applesauce v7"
      contains: "npm:applesauce-signers@^7.3.0"
    - path: "packages/cli/package.json"
      provides: "npm dependency ranges on applesauce v7"
      contains: "\"applesauce-relay\": \"^7.2.0\""
    - path: "apps/web/package.json"
      provides: "site dependency ranges on latest applesauce v7"
      contains: "\"applesauce-relay\": \"^7.2.0\""
    - path: ".changeset/cli-applesauce-v7.md"
      provides: "release note for the CLI dependency update"
      contains: "\"@napplet/cli\": patch"
  key_links:
    - from: "packages/cli/src/nostr-connect-pool.ts"
      to: "applesauce-relay Relay (static NIP-11 fetch hook)"
      via: "static assignment of proxiedInformationDocument, restored in closeNostrConnectPool"
      pattern: "Relay\\.fetchInformationDocument = "
    - from: "packages/cli/deno.json"
      to: "deno.lock"
      via: "npm:applesauce-relay@^7.2.0 / npm:applesauce-signers@^7.3.0 specifiers (used by the --node-modules-dir=none release compile)"
      pattern: "npm:applesauce-relay@\\^7\\.2\\.0"
    - from: "packages/cli/package.json"
      to: "pnpm-lock.yaml / packages/cli/node_modules"
      via: "pnpm install; root deno.json nodeModulesDir \"manual\" makes deno check and deno test read these node_modules"
      pattern: "applesauce-signers"
---

<objective>
Update every applesauce dependency in the napplet-web monorepo to the latest v7 releases (applesauce-core 7.1.3, applesauce-common 7.1.2, applesauce-relay 7.2.0, applesauce-signers 7.3.0) so the site and the CLI get the upstream bug fixes.

Purpose: apps/web is on early v7 (7.0.x); @napplet/cli is still on v5 (5.2.0), a major version behind, so its NIP-46 remote-signer and relay code miss upstream fixes and pull a second applesauce-core copy into the tree.

Output: bumped manifests and lockfiles, a small CLI migration for the two v5-to-v7 API breaks it actually hits, updated CLI tests, a patch changeset for @napplet/cli, green repo gates, and an open PR from `chore/applesauce-v7`.

Protocol scope: this is dependency maintenance. It touches no NIP-5D or NAP surface (no envelopes, manifest tags, sandbox or loading rules). NIP-46 handling stays inside applesauce-signers.
</objective>

<execution_context>
@$HOME/.claude/gsd-core/workflows/execute-plan.md
@$HOME/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@./CLAUDE.md
@.planning/STATE.md
@apps/web/package.json
@packages/cli/package.json
@packages/cli/deno.json
@packages/cli/src/nostr-connect-pool.ts
@packages/cli/src/applesauce-pool.ts

Facts verified while planning (npm view on 2026-12-08, plus the published 7.2.0 / 7.3.0 type definitions):

- Imports in use. apps/web: `applesauce-common/helpers` (normalizeBlossomServer and napplet manifest helpers in src/lib/catalog.ts, media.ts, player/verify.ts), `applesauce-core` EventStore and `applesauce-core/helpers` Filter, and `applesauce-relay` RelayPool plus SyncDirection (dynamic import in src/lib/store.ts, and store.test.ts). CLI: src/applesauce-pool.ts (type NostrPool), src/nostr-connect-pool.ts (Relay, RelayInformation, RelayPool from `applesauce-relay/pool`, NostrConnectSigner), src/nostr-connect.ts and src/remote-signer.ts (NostrConnectSigner, PrivateKeySigner), tests/nostr_connect_test.ts.
- Root deno.json is a workspace with `"nodeModulesDir": "manual"`, so `deno check` and `deno test` resolve npm packages from the node_modules that pnpm installs. The release compile tasks use `--node-modules-dir=none` and resolve through the root deno.lock and Deno's global cache, as the `standalone-cli.yml` workflow does.
- The root deno.lock is the workspace lockfile. packages/cli/deno.lock is tracked but stale: an older snapshot that still pins applesauce 5.2.0 and lists fewer CLI deps. No workflow or script references it.
- nostr-connect-pool.ts is not re-exported from packages/cli/src/mod.ts, so the CLI's public API doesn't change. That makes a patch changeset correct.
- apps/web (`@napplet/web`) is `private: true` and the repo has never added a changeset for it. Don't add one.
- Root package.json has `"packageManager": "pnpm@10.8.0"`; local pnpm is 10.8.0.
</context>

<tasks>

<task type="auto">
  <name>Task 1: Bump apps/web applesauce packages to the latest v7 and verify the site</name>
  <files>apps/web/package.json, pnpm-lock.yaml</files>
  <action>
Orient first, per CLAUDE.md step 0: run `git status`, `git branch --show-current` (it must be `chore/applesauce-v7`) and `git log --oneline -5`. The tree was clean at planning time. If it isn't clean now, leave other people's changes alone and never `git stash`.

In apps/web/package.json, change exactly three ranges: `applesauce-common` from ^7.0.0 to ^7.1.2, `applesauce-core` from ^7.0.3 to ^7.1.3, and `applesauce-relay` from ^7.0.0 to ^7.2.0. Leave every other dependency alone. Edit the ranges by hand and then run `pnpm install` from the repo root. Don't use `pnpm update`, because it can rewrite the root `packageManager` field and bump unrelated dependencies.

Lockfile hygiene: the root package.json must be byte-identical (`git diff --quiet package.json`). In `git diff pnpm-lock.yaml`, the only changes should be the apps/web importer's applesauce specifiers and versions, the applesauce-* package and snapshot entries, and their own transitive dependencies (for example nostr-tools ^2.26, nanoid 6, @noble/hashes 2, @scure/base 2, hash-sum, light-bolt11-decoder, fast-deep-equal, rxjs). The CLI's applesauce 5.2.0 entries are still expected at this point; Task 2 removes them. If unrelated entries changed, restore pnpm-lock.yaml with `git checkout -- pnpm-lock.yaml` (it's your own uncommitted change) and try again. Never hand-edit the lockfile.

These are minor bumps inside v7, so no source changes are expected. If type-check reports a changed helper signature in catalog.ts, media.ts, player/verify.ts or store.ts, make the smallest call-site change that keeps behavior identical and record it for the SUMMARY.

Run the verify commands below. Then commit only your paths. Check `git diff --cached` and `git log -1` first, because the user sometimes commits in parallel. The shell is zsh, so pass paths through an array: `files=(apps/web/package.json pnpm-lock.yaml); git commit --only -m "chore(web): update applesauce to latest v7" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "${files[@]}"`.
  </action>
  <verify>
    <automated>cd /home/robert/Projects/napplet-web && node -e "const fs=require('fs');for(const p of ['applesauce-common','applesauce-core','applesauce-relay'])console.log(p,JSON.parse(fs.readFileSync('apps/web/node_modules/'+p+'/package.json','utf8')).version)" && git diff --quiet package.json && pnpm turbo run build --filter=@napplet/web && pnpm --filter @napplet/web type-check && NODE_OPTIONS=--no-webstorage pnpm --filter @napplet/web test:unit</automated>
  </verify>
  <done>apps/web/node_modules resolves applesauce-common 7.1.2, applesauce-core 7.1.3 and applesauce-relay 7.2.0 (or a newer 7.x). The @napplet/web build, type-check (astro check plus svelte-check) and vitest suite pass. The root package.json is unchanged. The pnpm-lock.yaml diff contains only applesauce and transitive entries. A `chore(web)` commit with the Co-Authored-By trailer exists on chore/applesauce-v7.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Migrate @napplet/cli from applesauce v5 to v7 (relay 7.2.0, signers 7.3.0)</name>
  <files>packages/cli/package.json, packages/cli/deno.json, pnpm-lock.yaml, deno.lock, packages/cli/src/nostr-connect-pool.ts, packages/cli/src/nostr-connect.ts, packages/cli/src/remote-signer.ts, packages/cli/tests/nostr_connect_test.ts, .changeset/cli-applesauce-v7.md</files>
  <behavior>
    - The shared NIP-46 pool from ensureNostrConnectPool is the static NostrConnectSigner.pool, has no liveness sources, and passes cold relays through untouched: pool.filterRelays(["wss://relay.example"]) returns exactly that list. closeNostrConnectPool clears the static pool.
    - proxiedInformationDocument(url) returns a Promise, not an Observable. It resolves to null when the relay is unreachable or network permission is denied, and never rejects.
    - Without an active proxy, ensureNostrConnectPool leaves Relay.fetchInformationDocument as the original function, and it is still the original after closeNostrConnectPool.
    - The existing bunker:// paste and nostrconnect:// QR tests in nostr_connect_test.ts pass unchanged against v7 through the injected in-memory pool (createApplesaucePool).
  </behavior>
  <action>
1. Ranges. In packages/cli/package.json, set `applesauce-relay` to ^7.2.0 and `applesauce-signers` to ^7.3.0. In packages/cli/deno.json imports, set `npm:applesauce-relay@^7.2.0` and `npm:applesauce-signers@^7.3.0`. Both manifests must agree: the package ships to npm (package.json) and to JSR and the compiled binaries (deno.json), and in Deno's manual node_modules mode a mismatch makes resolution fail. Don't change the nostr-tools, rxjs, @scure/base or any other range. The exception: if `deno check` fails only because two nostr-tools copies give the event types different identities, and a cast at the adapter boundary can't fix it (the pattern applesauce-pool.ts already uses), then bump nostr-tools in both manifests and explain why in the SUMMARY. Then run `pnpm install` from the repo root (not `pnpm update`) and confirm packages/cli/node_modules/applesauce-relay is 7.2.0 and applesauce-signers is 7.3.0 by reading their package.json files.

2. Break A, the NIP-11 fetch hook (nostr-connect-pool.ts). In v7 the hook is `static fetchInformationDocument(url: string): Promise<RelayInformation | null>`. In v5 it returned an Observable. Change `proxiedInformationDocument` to return `Promise<RelayInformation | null>`: return the async reader's result directly, or fold `readInformation` into it. Remove the rxjs `from` and `Observable` imports once nothing uses them. Keep the ws-to-http and wss-to-https mapping, the `Accept: application/nostr+json` header, the 10 s `AbortSignal.timeout`, routing through `networkFetch`, and null on any failure. Update the JSDoc so `@returns` describes the Promise, and keep `@param` and `@example`. Keep capturing `directInformationDocument` and restoring it in closeNostrConnectPool. The published v7 relay.js still calls the static `Relay.fetchInformationDocument(this.url)` when it loads relay information, so this assignment is still the right proxy hook. Don't use the new `informationCache` relay option instead: it's a cache, not a fetch hook, and wouldn't route through the proxy.

3. Break B, offline relay skipping (nostr-connect-pool.ts, around line 44). The v7 RelayPool no longer has the v5 boolean that skipped relays that weren't ready yet. Skipping is now opt-in through liveness sources (the `liveness` option in RelayPoolOptions, applied by `pool.filterRelays`). With no liveness source, every requested relay is used, including cold ones, which is the behavior the CLI wanted. Delete the line that set the v5 flag. Rewrite the comment above it to say the pool is created without liveness sources so cold relays are included in the first NIP-46 publish and subscription. In that comment, describe the removed v5 flag in words rather than quoting its property name. Don't add liveness sources.

4. Deprecated names. These still compile, but switch to the v7 names, which carry the same values.
   (a) The `secret` field of a parsed bunker pointer is deprecated in favour of `bunkerSecret`, and v7 parseBunkerURI fills both from the URI's `secret` parameter. In nostr-connect.ts `awaitPaste`, type the pointer with `BunkerURI` (type import from `applesauce-signers/helpers`) and read `bunkerSecret`. Do the same in remote-signer.ts `createBunkerUrlRemoteSigner`, passing `pointer.bunkerSecret` to `connect()`.
   (b) NostrConnectSigner's `secret` getter is deprecated and now just returns `connectSecret`. In nostr-connect.ts `awaitScan`, read `connectSecret`.
   Keep the `RemoteSession.secret` field name and the values stored in it exactly as they are.

5. Confirmed unchanged in v7, so these need no edits beyond what `deno check` reports: the NostrConnectSigner constructor options (relays, remote, signer, pool); `connect(bunkerSecret?)`; `waitForSigner(abort)`; `fromBunkerURI(uri, { signer, permissions, pool })`; `parseBunkerURI`; `getPublicKey`; `signEvent`; `close`; the static `pool`; the NostrPool shape `{ subscription, publish }` (subscription may return any ObservableInput, so the AsyncIterable adapter in applesauce-pool.ts still fits); `new RelayPool({ WebSocket })`; `pool.relays`; and `pool.remove(url, true)`. The v7 defaults keep `autoSwitchRelays` off and add a 60 s request timeout, while the CLI's own 30 s timeouts still apply first. Run `deno task --cwd packages/cli check`. If it reports more errors, make the smallest behavior-preserving fix at the boundary and record each one in the SUMMARY.

6. Tests (tests/nostr_connect_test.ts). The test "ensureNostrConnectPool wires applesauce signer static pool fallback" asserts the removed v5 flag at line 135. Replace that assertion with the v7 contract from the behavior block: no liveness sources (`pool.liveness.length` is 0), and `pool.filterRelays([...])` returns its input unchanged. Add a test that captures `Relay.fetchInformationDocument` (import `Relay` from `applesauce-relay`) before ensureNostrConnectPool and asserts it is still the same function after ensure (no proxy configured) and after close. Add a test that `proxiedInformationDocument("ws://127.0.0.1:9")` is an `instanceof Promise` and resolves to `null`. The unit tests run without `--allow-net`, so the fetch is denied and the function has to swallow that. If Deno's op sanitizer flags the pending 10 s `AbortSignal.timeout` timer in that one test, set `sanitizeOps: false` on that test only, with a one-line comment saying why. Leave the existing bunker:// paste and QR-scan tests untouched; they're the regression proof for the signer flows. Run `deno task --cwd packages/cli test:unit` and confirm everything passes.

7. Lockfiles and the release binary. Running `deno task --cwd packages/cli check` and `test:unit` updates the root deno.lock, because the lock isn't frozen. Next, compile the release target the same way CI does: `deno task --cwd packages/cli compile:linux-x86_64`. This resolves npm packages through the root deno.lock and the global cache (`--node-modules-dir=none`, quickjs engine). Then, from the repo root, run `NAPPLET_TEST_STANDALONE=1 NAPPLET_TEST_BINARY=packages/cli/dist/napplet-linux-x86_64 deno test --node-modules-dir=none -A packages/cli/tests/standalone_integration_test.ts`.
   Afterwards the root deno.lock must show `npm:applesauce-relay@^7.2.0` and `npm:applesauce-signers@^7.3.0` among the specifiers and in the packages/cli workspace member, with no applesauce ^5 specifier. Review `git diff deno.lock` and never hand-edit it. If Deno also reconciled unrelated entries, keep them only when they match unchanged manifest ranges, and name them in the SUMMARY and the PR body.
   Leave packages/cli/deno.lock alone. It's an orphaned, stale snapshot that the workspace doesn't read, so don't edit, regenerate or delete it here. Confirm Deno left it unchanged and flag it as a follow-up in the SUMMARY and the PR: it still names applesauce 5.2.0.
   Run `pnpm install` once more if Task 2 changed resolution, and confirm `grep -E "applesauce-[a-z]+@5\." pnpm-lock.yaml` finds nothing and that only one applesauce-core version remains in the lockfile.

8. Changeset. Create `.changeset/cli-applesauce-v7.md` with frontmatter `"@napplet/cli": patch`. Write the body as one unwrapped paragraph: it updates applesauce-relay to 7.2.0 and applesauce-signers to 7.3.0 (from 5.2.0) to pick up upstream NIP-46 and relay fixes, and CLI commands, flags and the exported API are unchanged. This is a patch per CLAUDE.md: the shipped output changed, but the public API didn't break, since nostr-connect-pool.ts isn't exported from mod.ts. No changeset for @napplet/web.

9. Commit. Check `git diff --cached` and `git log -1` first. Run `git add .changeset/cli-applesauce-v7.md` (it's a new file), then `files=(packages/cli/package.json packages/cli/deno.json pnpm-lock.yaml deno.lock packages/cli/src/nostr-connect-pool.ts packages/cli/src/nostr-connect.ts packages/cli/src/remote-signer.ts packages/cli/tests/nostr_connect_test.ts .changeset/cli-applesauce-v7.md); git commit --only -m "chore(cli): update applesauce-relay and applesauce-signers to v7" -m "<body: the two v7 API breaks handled and the deprecated-name switches>" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "${files[@]}"`. Drop deno.lock or pnpm-lock.yaml from the array if they ended up unchanged.
  </action>
  <verify>
    <automated>cd /home/robert/Projects/napplet-web && ! grep -rqn ignoreOffline packages/cli/src packages/cli/tests && grep -q 'Promise<RelayInformation | null>' packages/cli/src/nostr-connect-pool.ts && grep -q 'connectSecret' packages/cli/src/nostr-connect.ts && grep -q 'bunkerSecret' packages/cli/src/nostr-connect.ts && grep -q 'bunkerSecret' packages/cli/src/remote-signer.ts && grep -q '"npm:applesauce-relay@^7.2.0"' packages/cli/deno.json deno.lock && grep -q '"npm:applesauce-signers@^7.3.0"' deno.lock && ! grep -q 'npm:applesauce-[a-z]*@^5' deno.lock packages/cli/deno.json && ! grep -qE 'applesauce-[a-z]+@5\.' pnpm-lock.yaml && grep -q '"@napplet/cli": patch' .changeset/cli-applesauce-v7.md && deno task --cwd packages/cli check && deno task --cwd packages/cli test:unit</automated>
  </verify>
  <done>Both CLI manifests are on applesauce-relay ^7.2.0 and applesauce-signers ^7.3.0. `deno task check` and `deno task test:unit` pass, including the updated pool test and the new NIP-11 hook tests. The linux-x86_64 binary compiles and the standalone integration test passes. pnpm-lock.yaml and the root deno.lock contain no applesauce 5.x. packages/cli/deno.lock is untouched and flagged. The changeset exists. A `chore(cli)` commit with the Co-Authored-By trailer is on the branch.</done>
</task>

<task type="auto">
  <name>Task 3: Repo-wide gates, stale-reference sweep, slop gate, SUMMARY, push and PR</name>
  <files>.planning/quick/261208-dpb-update-applesauce-deps-to-latest-v7/261208-dpb-SUMMARY.md</files>
  <action>
1. Stale-reference sweep. Look for leftover v5 pins outside lockfiles, changelogs, planning notes and the flagged orphan lock: `grep -rnE "applesauce-(relay|signers|core|common)(@|\": \")\^?5" --include=*.json --include=*.ts --include=*.md --include=*.yaml --include=*.yml . --exclude-dir=node_modules --exclude-dir=.planning --exclude=CHANGELOG.md --exclude=deno.lock --exclude=pnpm-lock.yaml`. Expect no hits. Fix any real hit in its own file and commit it separately. The apps/web README mentions applesauce without a version, so it needs no edit.

2. Definition-of-done gates (CLAUDE.md step 5), from the repo root: `pnpm build` (turbo; this compiles every CLI release target), `pnpm type-check`, and `NODE_OPTIONS=--no-webstorage pnpm -r test:unit` (the flag works around Node 26's built-in localStorage shadowing jsdom). All three must pass. If `pnpm build` fails only with ENOSPC or another environment error in the standalone compiler, while the linux-x86_64 compile from Task 2 passed, record it as environmental with the exact error and don't treat it as a regression.

3. AI-slop gate: run `pnpm dlx aislop@0.12.0 scan .`, the version pinned by `.github/workflows/ai-slop.yml`. Target 100/100. The accepted baseline is 98/100 with only the pre-existing deepmerge dependency advisory. Don't change `.aislop/config.yml`. If new external dependency advisories come from the v7 transitive dependencies, list them in the SUMMARY and the PR body; don't silence them.

4. Final hygiene. `git diff main -- package.json` must be empty, so packageManager is still pnpm@10.8.0. pnpm-lock.yaml must have exactly one applesauce-core version and no applesauce 5.x. `git status --short` must show no stray tracked changes; compiled binaries go to the gitignored dist/.

5. Write `.planning/quick/261208-dpb-update-applesauce-deps-to-latest-v7/261208-dpb-SUMMARY.md` using the summary template. Cover the versions before and after for both consumers; the two v7 breaks handled in the CLI (the NIP-11 hook is now a Promise; offline skipping is now opt-in liveness, with none configured); the deprecated-name switches (bunkerSecret, connectSecret); any extra boundary fixes; the verification output with real numbers (test counts, aislop score); and the flagged orphan packages/cli/deno.lock. Commit it with PLAN.md, again with `git commit --only` and the Co-Authored-By trailer.

6. Ship, as part of the definition of done, without waiting to be asked. Run `git push -u origin chore/applesauce-v7`, then `gh pr create --base main --title "chore: update applesauce dependencies to latest v7"`. Write the PR body in the casual, collegial voice from CLAUDE.md, starting with what works. Cover: what changed (apps/web 7.0.x to 7.1.x/7.2.0; CLI 5.2.0 to relay 7.2.0 and signers 7.3.0); why (upstream bug fixes, and one applesauce-core copy instead of two); the CLI migration notes; that no NIP-5D or NAP protocol surface is touched; the verification output; and known gaps said plainly. The gaps: the other four release targets were built by `pnpm build` but only linux-x86_64 was run, CI covers the rest; no live NIP-46 bunker was used, only the in-memory signer tests; and the orphaned packages/cli/deno.lock still pins v5 as a suggested follow-up. End the body with the line `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Add the PR URL to the SUMMARY, commit, and push again. If the orchestrator later adds a docs commit (STATE.md) to this branch, push again so the PR carries it.
<!-- planner-region-allow: applesauce-[a-z]+@5\. -->
  </action>
  <verify>
    <automated>cd /home/robert/Projects/napplet-web && git diff --quiet main -- package.json && ! grep -qE 'applesauce-[a-z]+@5\.' pnpm-lock.yaml && test "$(grep -oE '^  applesauce-core@[0-9.]+' pnpm-lock.yaml | sort -u | wc -l)" -eq 1 && pnpm build && pnpm type-check && NODE_OPTIONS=--no-webstorage pnpm -r test:unit && test -f .planning/quick/261208-dpb-update-applesauce-deps-to-latest-v7/261208-dpb-SUMMARY.md && gh pr view chore/applesauce-v7 --json url -q .url</automated>
  </verify>
  <done>No stale applesauce v5 references remain outside the flagged orphan lock and historical files. `pnpm build`, `pnpm type-check` and `pnpm -r test:unit` pass. aislop is at 100/100 or the 98/100 deepmerge-only baseline, and any new advisories are reported. SUMMARY.md exists with evidence. The branch is pushed and a PR against main is open with the body described above.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| npm registry / Deno npm cache -> build and shipped CLI | New applesauce v7 versions and their transitive packages enter the site build, the npm/JSR CLI and the compiled binaries |
| CLI -> relays and NIP-46 remote signer (optionally through --proxy) | WebSocket and NIP-11 HTTP traffic. The proxy is the user's privacy boundary |
| CLI -> NIP-46 remote signer authorization | bunker:// and nostrconnect:// secrets authorize the client to the signer |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-dpb-SC | Tampering | pnpm install / Deno npm resolution of applesauce v7 | high | mitigate | No new top-level packages: all four applesauce packages are existing direct dependencies (package legitimacy already established), so no blocking legitimacy checkpoint is needed. Target versions were confirmed with npm view. Lockfiles pin exact versions with integrity hashes. Tasks 1 and 2 restrict lockfile diffs to applesauce and its own transitive entries, avoid `pnpm update`, and keep root package.json byte-identical. aislop dependency advisories are reviewed and reported in Task 3 |
| T-dpb-01 | Information Disclosure | nostr-connect-pool.ts NIP-11 hook under --proxy | medium | mitigate | proxiedInformationDocument is retyped to the v7 Promise contract, so deno check type-checks the static assignment. v7 relay.js still invokes the static hook. New unit tests check restore-on-close and null-on-failure, and the existing proxy_test.ts "every relay call site goes through proxies" test must stay green |
| T-dpb-02 | Spoofing | NIP-46 secret handling (bunker vs connect secret) | medium | mitigate | Deprecated names map to their exact v7 equivalents (bunkerSecret from parseBunkerURI, connectSecret from the signer getter) with values unchanged. The existing paste and QR tests in nostr_connect_test.ts prove both flows still authorize |
| T-dpb-03 | Denial of Service | v7 RelayPool liveness and the 60 s request default | low | accept | No liveness sources are configured, so cold relays aren't skipped. The CLI's own 30 s connect and pubkey timeouts still fire first. Behavior matches v5 with the offline flag off |
| T-dpb-04 | Tampering | Compiled standalone binary (quickjs, --node-modules-dir=none) with the new dependency graph | medium | mitigate | Task 2 compiles linux-x86_64 from the updated deno.lock and runs standalone_integration_test.ts. Task 3's `pnpm build` compiles every target, and the standalone-cli CI matrix runs the others |
</threat_model>

<verification>
- apps/web: applesauce-common 7.1.2, applesauce-core 7.1.3 and applesauce-relay 7.2.0 resolved; build, type-check and vitest pass.
- CLI: package.json and deno.json agree on applesauce-relay ^7.2.0 and applesauce-signers ^7.3.0; deno check and deno test pass; linux-x86_64 compiles and passes the standalone integration test.
- pnpm-lock.yaml: no applesauce 5.x and a single applesauce-core version. Root deno.lock: v7 specifiers only. packages/cli/deno.lock untouched and flagged.
- Repo: `pnpm build`, `pnpm type-check` and `NODE_OPTIONS=--no-webstorage pnpm -r test:unit` pass; aislop is at or above baseline; root package.json unchanged.
- Changeset `.changeset/cli-applesauce-v7.md` (`@napplet/cli`: patch) present; no changeset for private @napplet/web.
- PR open from chore/applesauce-v7 to main.
</verification>

<success_criteria>
Every applesauce dependency in the monorepo resolves to the latest v7 (core 7.1.3, common 7.1.2, relay 7.2.0, signers 7.3.0). The CLI's NIP-46 and proxy behavior is preserved and proven by tests and a compiled-binary run. All repo gates are green. The change ships as atomic commits plus a patch changeset in an open PR, with no unrelated dependency or packageManager drift.
</success_criteria>

<output>
Create `.planning/quick/261208-dpb-update-applesauce-deps-to-latest-v7/261208-dpb-SUMMARY.md` when done.
</output>
