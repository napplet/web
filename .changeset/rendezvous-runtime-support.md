---
"@napplet/core": minor
"@napplet/nap": minor
"@napplet/sdk": minor
"@napplet/shim": minor
"@napplet/conformance": minor
"@napplet/vite-plugin": patch
"@napplet/conformance-cli": patch
---

Add a provisional binding for the NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a) across types, domain helpers, runtime injection, SDK, manifest inference, and conformance tooling. The proposal is not on the NAP track yet, so this surface may change or be withdrawn. The `rendezvous` domain exposes `info`, `host`, `update`, `list`, `join`, `invite`, `admit`, `send`, `sendBytes`, `close`, and a local `onEvent` listener for cross-shell live sessions. Error results reject as a `RendezvousError` carrying the proposal's failure `reason`. Signaling, discovery, admission, NAT traversal, consent, and peer connections stay with the host runtime.
