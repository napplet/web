---
"@napplet/core": minor
"@napplet/nap": minor
"@napplet/sdk": minor
"@napplet/shim": minor
"@napplet/conformance": minor
"@napplet/vite-plugin": patch
"@napplet/conformance-cli": patch
---

Add experimental support for the [NAP-FLOW draft](https://github.com/napplet/naps/pull/170) and [Web transfer proposal](https://github.com/napplet/naps/pull/166). An authorized shell can offer a clock and send bounded work over the existing private connection. Processor bindings handle cancellation, signals, typed views and single-recipient transfers. The reference fixture exercises offline processing and the plugin recognizes the optional `flow` domain. The [NIP-5D wire wording](https://github.com/nostr-protocol/nips/pull/2303) still needs to allow these binary payloads.
