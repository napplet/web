---
"@napplet/core": minor
"@napplet/nap": minor
"@napplet/sdk": minor
"@napplet/shim": minor
"@napplet/conformance": minor
"@napplet/vite-plugin": patch
"@napplet/conformance-cli": patch
---

Add experimental support for the [reviewed NAP-FLOW text](https://github.com/napplet/naps/blob/6a8139cd/naps/NAP-FLOW.md) and [Web transfer proposal](https://github.com/napplet/naps/pull/166). An authorized shell can offer a clock and send bounded work over the existing private connection. Processor bindings handle cancellation, signals, typed views, single-recipient transfers, bounded deferred retirement, and private-transport-loss cleanup. Delivery failure now ends reachable work as `failed`, while revocation and session replacement remain `revoked`. The reference fixture exercises offline processing and the plugin recognizes the optional `flow` domain. This remains experimental: the [NIP-5D wire wording](https://github.com/nostr-protocol/nips/pull/2303) still needs to allow these binary payloads.
