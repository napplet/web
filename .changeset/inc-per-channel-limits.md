---
"@napplet/nap": patch
---

INC: when the unclaimed inbound-handle buffer is full, close the arriving channel with a `buffer overflow` reason instead of evicting and closing the oldest retained channel. NAP-INC now applies limits per channel, so one channel's arrival no longer closes another. Doc comments drop the stale per-message ACL wording.
