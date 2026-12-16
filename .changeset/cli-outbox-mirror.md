---
"@napplet/cli": minor
---

`napplet deploy` now also publishes accepted events to the signer's NIP-65 write relays and mirrors every blob to the signer's BUD-03 Blossom servers, using BUD-04 `/mirror` and falling back to upload. Both are best-effort, on by default, and can be turned off with `--no-outbox` / `--no-mirror` or `outbox: false` / `mirror: false` in config.
