---
"@napplet/cli": minor
---

Add `napplet build`, which produces the same `index.html` sha256 from the same source on any machine. It builds committed files (or a clean copy without git) with a pinned Node and package manager, installs from the lockfile, and keeps your shell's variables and ignored files such as `.env.local` out of the artifact. `--expect <sha256>` verifies a published hash and `--check` builds twice to catch nondeterministic builds.
