---
quick_id: 261213-rpb
slug: napplet-build-reproducible
date: 2026-12-13
---

# Quick task: `napplet build`, a reproducible build

Goal: the same source produces the same sha256 for the single-file `dist/index.html`, whoever builds it.

## Evidence (current vite-plugin, one input changed at a time)

Stable: repeat build, different directory, `TZ`/`LC_ALL`, unused `VITE_*`. Hash changes: a gitignored `.env.local`, a `VITE_*` shell variable the code reads, CRLF line endings in the sources. Unpinned dependencies and host toolchain are also uncontrolled.

## Tasks

1. `packages/cli/src/build.ts` + `build-command.ts`: export committed source (LF) to a temp dir, pinned managed Node and package manager, frozen lockfile, allowlisted environment, hash, copy output back; `--expect`, `--check`, `--json`, `--out`.
2. Deno tests with real git and an injected toolchain.
3. Help, README, docs, skills, changeset.

No protocol surface: no new tags, meta or build-failing plugin assertions.
