---
"@napplet/shim": patch
---

The bundled `prelude.global` picks up the INC binding change: a full unclaimed inbound-handle buffer closes the arriving channel instead of evicting the oldest retained one.
