---
quick_id: 261220-e2k
status: complete
date: 2026-12-20
branch: feat/wasm-projection
---

# Standalone WASM builds

The CLI delegates `wasm build` and `wasm check` to the [WASM toolkit](https://github.com/napplet/wasm) and leaves web discovery and deployment unchanged. The [WASM projection draft](https://github.com/napplet/naps/blob/c10e73c8ed0e81bc3e2421a3f336eed4defadb39/projections/wasm.md) defines the manifest and ABI. The checker validates bytes and structure. Publisher authentication stays with the shell.

The compiled macOS ARM64 CLI fetched [the pinned toolkit](https://github.com/napplet/wasm/tree/f68a2889b443cfde2e22e3e329beb1b1edd4f2ad), built Snake and preserved both contract lists. The resulting 1,250,624-byte module matched the SDK build. The CLI packaged and checked the headless Theme Reader with a populated tool cache and empty host PATH. The opt-in smoke test checks the digest independently, repackages the same bytes using default paths and rejects altered bytes and overlapping declarations.

All 13 workspace build tasks passed, including five CLI targets. Workspace type checks and 1,714 unit tests passed. The assembled site passed all 114 internal URL checks. The quality gate scored 73/100, with existing dependency and duplicate-code findings outside the CLI.
