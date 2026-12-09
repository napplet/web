---
quick_id: 261209-h7r
status: complete
date: 2026-12-09
branch: feat/lab-auto-run-non-revoking
---

# Summary: run-all settles destructive probes that cannot revoke

Follow-up to #380. Destructive probes may declare a `precheck` that can never trip revocation; run all runs it and records a result when it settles the probe. `nested.hello.dropped` and `revoke.child.blank` precheck by asking every frame path for an element without inserting one: if the shell refuses all of them, the probe passes as Prevented. They are listed above the manual-only destructive probes. `frame.lock.blob` stays manual: the only test is the navigation itself (this run it revoked with `second-load`).

Verification: lab type-check, 91 unit tests, `test:paja` (lock `auto,on`) PAJA CHECK: OK (`paja-check.log`); with the lock on both child probes pass inside run all, under `auto` they read "Needs manual run".
