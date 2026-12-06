---
quick_id: 261206-inc
slug: chase-nap-inc-162
date: 2026-12-06
status: complete
---

# Chase NAP-INC to napplet/naps 005a70f (#162)

- Wire unchanged upstream; no message type or field added or removed here.
- Shim: a full unclaimed-handle buffer closes the arriving channel with `buffer overflow` instead of evicting the oldest retained channel (per-channel limits). New tests cover event-buffer and handle-buffer overflow; the handle test fails on the old shim.
- `inc/types.ts` JSDoc: dropped the per-message ACL wording, 15 message types, broadcast per-peer deliver-or-close.
- Docs: rewrote `apps/docs/naps/inc.md`; repointed shim/SDK READMEs and tutorials from PR #89 `4593ce9` to the living NAP-INC.
- Catalog: `inc` now points at napplet/naps#162 with a refreshed observation baseline; changesets for `@napplet/nap` and `@napplet/core`.
- Retired the shell command topics (`STREAM_*`, `KEYBINDS_*`, `WM_FOCUSED_WINDOW_CHANGED`) from `@napplet/core` `TOPICS` (breaking, minor changeset); #162 forbids runtime-consumed topics.
- `@napplet/shim` patch changeset: its IIFE prelude inlines the INC binding.
- Protocol-site snapshot refreshed to 005a70f; `check-protocol.mjs apps/web/dist` verifies 52 pages.
- Verified: release-tooling (clean worktree), build, type-check, `pnpm -r test:unit`, protocol, maturity, tutorial, skills, agent-output, JSR. Slop gate 87/100, dependency advisories only (no dependency changes on this branch).
- Flagged, not changed: web projection has no payload value model or size limit (no cap added); `inc.channel.close` has no `reason` field, so a binding-side limit can't tell the peer why; the reference shell doesn't send `inc.channel.closed`; @kehto/shell's silent channel drop (named in #162).
