---
quick_id: 261213-rpb
status: complete
date: 2026-12-13
---

# Summary: `napplet build`

Added `napplet build` to `@napplet/cli`. It builds committed source (or a clean copy without git) with the CLI's pinned Node, installs from the lockfile and hides host variables from the build.

## Verified on macOS arm64

- LF clone, CRLF clone with `.env.local` and `VITE_*` set, and a copy without git: one hash. Plain `pnpm build` on the two clones gave two.
- Security Lab (Svelte, pnpm workspace): same hash from two clones, `--check` passes.
- Stock template and a fresh `napplet create` scaffold: same hash, `--check` passes.
- Compiled standalone binary matches the Deno run.

Not run: Linux, Windows, npm lockfiles end to end.
