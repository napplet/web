---
"@napplet/cli": patch
---

Update applesauce-relay to 7.2.0 and applesauce-signers to 7.3.0 (from 5.2.0) to pick up upstream NIP-46 and relay fixes. CLI commands, flags and the exported API are unchanged. One behavior is stricter: when pairing by scanning the nostrconnect:// QR, the remote signer's connect response must now echo the QR's secret, as NIP-46 asks, so a signer that replies with a bare `ack` no longer pairs. Pasting a bunker:// URL works as before.
