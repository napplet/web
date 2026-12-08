---
status: complete
---

# Installation-aware CLI update

`napplet update` replaces official standalone binaries using the stable release and its checksums. JSR prints a Deno reinstall command, and other installations get manual guidance.

Workspace build and type-check passed. A temporary Linux binary successfully replaced itself with the live stable release. The CLI suite passed 282 tests, with one failure in the unrelated NIP-46 proxy integration fixture and four skips. Non-CLI unit suites passed. The standalone CI matrix runs the Windows handoff test. The changed-code scan found no new issues; its dependency advisories also appear on the base branch.
