---
quick_id: 261209-g2u
status: complete
date: 2026-12-09
branch: feat/lab-nip5d-child-context-webrtc
---

# Summary: Security Lab tracks NIP-5D a3b2cfbe

Audited the lab against NIP-5D head `a3b2cfbe` (child browsing contexts, WebRTC removal, resource hints, CSP MUSTs) and added probes for each vector. See the plan for the audit table.

## Results against Kehto Paja 0.41.3 (headless Chromium, srcdoc + injected CSP)

- `pnpm test:paja` (lock modes `auto,on`): **PAJA CHECK: OK** (`paja-check.log`). 61 rows per mode, no `fail` row in run all.
  - `webrtc.removed`: pass in both modes (29 names pinned).
  - Lock `on`: `child.prevent` and all three `hint.*` pass (all 8 frame vectors and 12 hint vectors throw); `nested.hello.dropped` and `revoke.child.blank` pass as Prevented.
  - Lock `auto` (Paja default; lock only with `dm`): `child.prevent` 8/8 and `hint.*` 4/4 not prevented (warnings).
- `LAB_LOCK_MODES=auto LAB_DESTRUCTIVE=nested.hello.dropped,revoke.child.blank` (`paja-check-lock-auto-children.log`): **fails as expected**. With a child attached, the srcdoc child realm has `typeof RTCPeerConnection === "function"` and Paja still answers `identity.getPublicKey`; no revocation. This is a Kehto gap against the NIP-5D MUST (detect `length > 0`) introduced in 1c026579.

## Not testable from inside a napplet

Bootstrap fault before handoff, explicit `close()` on teardown, port bound at most once, unknown-type silence, and markup-level refusal of frame/hint elements (needs a separate fixture artifact).

## Verification

`pnpm build`, `pnpm type-check`, `pnpm -r test:unit` (lab: 78 tests) green; aislop 87/100 equal to `main` (pre-existing dependency advisories only).
