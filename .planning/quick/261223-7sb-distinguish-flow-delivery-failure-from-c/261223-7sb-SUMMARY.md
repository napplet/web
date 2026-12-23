---
quick_id: 261223-7sb
subsystem: flow
tags: [flow, private-transport, lifecycle, vitest]
requires:
  - reviewed experimental FLOW lifecycle text
provides:
  - delivery-failure teardown that reports failed
  - revocation-compatible private transport teardown
  - queued explicit terminal precedence during deferred teardown
affects: [flow, private-transport]
tech-stack:
  added: []
  patterns:
    - first private-carrier loss reason owns one deferred retirement
    - inline schedulers defer guest FLOW callbacks to a captured timer
key-files:
  created: []
  modified:
    - packages/core/src/flow/types.ts
    - packages/core/src/flow/binding.ts
    - packages/nap/src/flow/transport.ts
key-decisions:
  - "Delivery failure uses failed. Revocation, replacement, disable and peer close use revoked."
  - "The earliest valid terminal reason survives disposal before a scheduled task runs."
  - "Deferred disposal collects queued terminals once, then drops all queued work before listener notification."
metrics:
  duration: 21min
  completed: 2026-12-23
status: complete
---

# Quick Task 261223-7sb: Distinguish FLOW delivery failure from capability revocation

**Private transport loss now ends reachable FLOW work as `failed`, while revocation paths remain `revoked` without changing the guest or wire surface.**

## Accomplishments

- Added the private-only binding disposal reason, defaulting to `revoked`, and proved matching behavior for direct and rendered factories.
- On carrier loss the first report blocks later FLOW traffic. The binding retires once after the event stack unwinds.
- Deferred guest callbacks when a host scheduler runs tasks inline.
- Retained the first explicit queued terminal during direct or private transport teardown while suppressing all queued pulls and signals.

## Task Commits

1. `84451d71` `fix(flow): distinguish failed binding teardown`
2. `38446cfe` `fix(flow): retain delivery failure through port loss`
3. `d40b570b` `fix(flow): defer inline scheduler callbacks`
4. `3905d9e8` `fix(flow): retain queued terminal on teardown`

## Verification

- core focused coverage passed across 42 tests with 280/282 statements (99.29%), 226/234 branches (96.58%), 40/40 functions, 230/230 lines.
- transport focused coverage passed across 7 tests with 67/68 statements (98.52%), 41/42 branches (97.61%), 14/14 functions, 54/54 lines.
- All 38 runtime injection checks passed across 15 files.
- PASS — `pnpm build`, `pnpm type-check`, `pnpm -r test:unit`, `pnpm check:jsr`, `pnpm test:protocol`, `pnpm test:agent-output`, and `git diff --check d4d8e864..HEAD`.
- BASELINE — cached aislop 0.12.0 scanned 3 changed files with no formatting, code-quality, AI-slop, or lint findings. It returned 64/100 solely for 4 existing dependency errors and 7 existing dependency warnings in the unchanged dependency graph.
- UNAVAILABLE — `pnpm slop --base d4d8e864` cannot run because this repository defines no `slop` script.

## Remaining Coverage Gaps

- Core's two uncovered statements are bounded-capacity or invalid-envelope guards. An unclaimed-opening overflow cannot occur while live-flow capacity is capped at 256, and the saturated queue's missing-flow-id guard requires an unsupported envelope. The remaining branches similarly cover invalid envelope variants or rejected capacity states.
- Transport's one uncovered branch is its identity guard after scheduled retirement. It cannot be reached through supported lifecycle inputs because the first loss blocks re-enabling or default-disposing the captured binding before that callback runs.

## Deviations from Plan

The local core and NAP package artifacts were rebuilt before cross-package regression checks so they exercised the current source.

## Known Stubs

None.

## Next Steps

No additional API, wire, or specification changes are required for this correction.
