---
quick_id: 261209-k4d
status: complete
date: 2026-12-09
branch: feat/lab-optional-domains
---

# Summary: Security Lab loads in shells that lack its NAP domains

All six NAP domains move from `R` to `O` tags, so a shell can no longer reject the lab over a missing domain (NIP-5D §Required and Optional Capabilities). Probes name the domains they need (`domains`); at load the lab reads `window.napplet` and marks probes whose domains are absent as skipped, keeps them out of run all, blurs them, and lists them under "Can't run in this shell" at the bottom. The destructive child probes make their port call through whichever of identity, storage, theme or relay is exposed.

Verification: lab type-check, svelte-check, 95 unit tests; `test:paja` (lock `auto,on`) PAJA CHECK: OK; `LAB_LOCK_MODES=on LAB_DISABLE_DOMAINS=relay,resource,inc,identity` PAJA CHECK: OK with 4 probes listed as not runnable (`paja-check-withheld.log`, screenshot in `proof/`).
