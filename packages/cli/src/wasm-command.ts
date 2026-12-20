/** Run the standalone WASM toolkit outside the compiled CLI's QuickJS runtime. */
import { isAbsolute, join } from "node:path";
import { WASM_HELP } from "./help.ts";
import { ensureManagedNode, verifyToolDownload } from "./managed-node.ts";
import type { PackageCliRunOptions } from "./package-runner.ts";
import { runCommand } from "./process.ts";
import { extractToolArchive } from "./tool-archive.ts";
import { cacheFileExists, toolCacheDir } from "./tool-cache.ts";

type ToolkitPin = { revision: string; sha256: string };
const TOOLKIT: ToolkitPin = {
  revision: "f68a2889b443cfde2e22e3e329beb1b1edd4f2ad",
  sha256: "e5022e55e45eb3975190621cb2a1d34ff2379b673221a5977af134757a45f62f",
};

interface Options extends Pick<PackageCliRunOptions, "runner" | "writeStdout" | "writeStderr"> {
  node?: typeof ensureManagedNode;
  pin?: ToolkitPin;
  fetcher?: typeof fetch;
}

// Keep only the archive in the cache and authenticate the bytes even on offline runs.
async function toolkitArchive(
  { revision, sha256 }: ToolkitPin,
  fetcher: typeof fetch,
): Promise<Uint8Array> {
  const cache = join(toolCacheDir(), "wasm");
  const path = join(cache, `${revision}.tar.gz`);
  if (await cacheFileExists(path)) {
    const bytes = await Deno.readFile(path);
    await verifyToolDownload(bytes, sha256);
    return bytes;
  }

  const response = await fetcher(`https://codeload.github.com/napplet/wasm/tar.gz/${revision}`, {
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) throw new Error(`WASM toolkit download failed: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  await verifyToolDownload(bytes, sha256);
  await Deno.mkdir(cache, { recursive: true });
  const staging = await Deno.makeTempFile({ dir: cache });
  try {
    await Deno.writeFile(staging, bytes);
    await Deno.rename(staging, path);
  } finally {
    await Deno.remove(staging).catch((error) => {
      if (!(error instanceof Deno.errors.NotFound)) throw error;
    });
  }
  return bytes;
}

async function withToolkit(
  { pin = TOOLKIT, fetcher = fetch }: Options,
  run: (script: string) => Promise<number>,
): Promise<number> {
  const local = Deno.env.get("NAPPLET_WASM_CLI");
  if (local) {
    if (!isAbsolute(local)) throw new Error("NAPPLET_WASM_CLI must be an absolute path");
    if (!await cacheFileExists(local)) throw new Error("NAPPLET_WASM_CLI does not point to a file");
    return await run(local);
  }
  const bytes = await toolkitArchive(pin, fetcher);
  const staging = await Deno.makeTempDir({ prefix: "napplet-wasm-" });
  try {
    await extractToolArchive(bytes, "tar.gz", staging);
    const script = join(staging, `wasm-${pin.revision}`, "bin/napplet-wasm.mjs");
    if (!await cacheFileExists(script)) throw new Error("WASM toolkit entrypoint missing");
    return await run(script);
  } finally {
    await Deno.remove(staging, { recursive: true });
  }
}

/**
 * Delegate WASM builds and checks. The toolkit owns compilation, ABI checks and manifests.
 * @param argv Subcommand and literal arguments.
 * @param options Private runtime, tool revision and process adapters for offline tests.
 * @returns Toolkit exit code, or 2 for an unsupported subcommand.
 * @example await commandWasm(["check", "dist", "--json"])
 */
export async function commandWasm(argv: readonly string[], options: Options = {}): Promise<number> {
  const write = options.writeStdout ?? console.log;
  const warn = options.writeStderr ?? console.error;
  const json = argv.includes("--json");
  if (!argv.length || ["help", "--help", "-h"].includes(argv[0])) {
    write(WASM_HELP);
    return 0;
  }
  if (!["build", "check"].includes(argv[0])) {
    const error = `Unknown WASM command: ${argv[0]}`;
    warn(json ? JSON.stringify({ error }) : `${error}\n${WASM_HELP}`);
    return 2;
  }
  try {
    return await withToolkit(options, async (script) => {
      const node = await (options.node ?? ensureManagedNode)();
      const result = await (options.runner ?? runCommand)(node.executable, [script, ...argv], {
        env: {
          ...node.env,
          NAPPLET_CI_SIGNING_KEY: "",
          NAPPLET_CI_KEY_REFERENCE: "",
          NAPPLET_KEYSTORE_PASSWORD: "",
        },
      });
      if (result.stdout) write(result.stdout.replace(/\n$/, ""));
      if (result.stderr) warn(result.stderr.replace(/\n$/, ""));
      return result.code;
    });
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    warn(json ? JSON.stringify({ error }) : error);
    return 1;
  }
}
