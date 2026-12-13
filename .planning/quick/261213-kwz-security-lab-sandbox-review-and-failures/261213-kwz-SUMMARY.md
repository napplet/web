---
quick_id: 261213-kwz
status: complete
date: 2026-12-13
branch: fix/security-lab-sandbox-failures
---

# Security Lab sandbox checks and failure visibility

Reviewed [NIP-5D PR 2303](https://github.com/nostr-protocol/nips/pull/2303) at c56ab13d. The [embedding policy change](https://github.com/dskvr/nips/commit/86dd9dd3c) warrants separate evidence for navigation prevention and revocation. Paja's browser check now observes the host policy during a pre-load loopback fixture and the manual post-load blob probe. Both lock modes passed with zero loopback requests. A negative fixture without the policy registered one request and failed the check.

Failures move to the top without changing execution order. The [before](proof/before.png), [after](proof/after.png) and [narrow](proof/light320.png) screenshots use a sandboxed Chromium fixture with a late CSP meta and no injected namespace. Checked reruns, column settings, the unavailable group and four viewport sizes in light and dark palettes.

Workspace build, type-check and unit tests passed, including 98 lab tests. Svelte reported zero errors and warnings. The quality gate passed at 80/100. The separate napplet conformance scan reported 7 passes, 6 skips and the expected forbidden-globals failure from the lab's deliberate probes.
