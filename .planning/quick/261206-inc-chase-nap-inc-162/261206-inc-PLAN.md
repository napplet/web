---
quick_id: 261206-inc
slug: chase-nap-inc-162
date: 2026-12-06
---

# Chase NAP-INC to napplet/naps master 005a70f (#162)

Upstream #162 leaves the INC wire unchanged. It retires the virtual-relay remnants (`shell:*` topic interception, INC as the shell's internal coordination bus), adds a Payloads section (projection-defined value model, value equality, the binding rejects oversized topic emits), and replaces the buffer-overflow rule with a per-channel limit rule (close that channel with a reason; never drop silently; broadcast delivers or closes each peer channel).

1. Shim: close the arriving channel, not the oldest retained one, when the unclaimed-handle buffer is full (per-channel limits).
2. Tests: event-buffer overflow closes only that channel with a reason and posts `inc.channel.close`; unclaimed-handle overflow closes the arriving channel and leaves the others.
3. `inc/types.ts`: drop the "per-message ACL" wording (spec says MAY), fix the message count (15, including `channel.opened`).
4. Docs: rewrite `apps/docs/naps/inc.md` (canonical link, channels, limits, payloads, no shell topics); sweep READMEs, apps/docs, skills.
5. Catalog: point `inc` at #162 and refresh its observation baseline; changeset for `@napplet/core` and `@napplet/nap`.
6. Refresh the committed protocol-site snapshot (`pnpm refresh:protocol`) in its own commit.
7. Verify (build, type-check, unit tests, protocol tests, slop gate) and open the PR.

No web-projection payload value model or size limit exists upstream, so no payload cap or rejection rule is added.
