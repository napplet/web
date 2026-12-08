---
status: complete
---

# Installation-aware CLI update

`napplet update` replaces official standalone binaries using the stable release and its checksums. JSR prints a Deno reinstall command, and other installations get manual guidance.

Workspace build and type-check passed. The Linux updater tests passed, and a temporary Linux binary successfully replaced itself with the live stable release. The existing standalone CI matrix runs the Windows handoff test. The changed-code scan found no new issues; its dependency advisories also appear on the base branch.
