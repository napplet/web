---
quick_id: 261220-e2k
status: complete
date: 2026-12-20
branch: feat/wasm-projection
---

# Standalone WASM builds

The CLI delegates `wasm build` and `wasm check` to the [WASM toolkit](https://github.com/napplet/wasm) and leaves web discovery and deployment unchanged. The [projection draft](https://github.com/napplet/naps/blob/6ca494ce66a7ad51e124ff3519d4414d078cbd57/projections/wasm-web.md) defines the manifest and ABI. The checker validates bytes and structure. Publisher authentication stays with the shell.

The compiled macOS ARM64 CLI fetched [the pinned toolkit](https://github.com/napplet/wasm/tree/26a703edd67612b7323c8d1dca5d267fec83ea8d), built Snake and preserved both contract lists. The resulting 1,250,052-byte module matched the SDK build. A cached offline check also passed for a headless guest. The opt-in smoke test checks the digest independently, repackages the same bytes using default paths and rejects altered bytes and overlapping declarations.

All 13 workspace build tasks passed, including five CLI targets. Workspace type checks and 1,714 unit tests passed. The assembled site passed all 114 internal URL checks. The quality gate scored 73/100, with existing dependency and duplicate-code findings outside the CLI.
