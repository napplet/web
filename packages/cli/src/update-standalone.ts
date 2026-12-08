import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { replaceAfterExit } from "./update-windows.ts";

const RELEASE = "https://github.com/napplet/web/releases/download/napplet-cli/";
const PLATFORM_ASSET: Record<string, string> = {
  "darwin-aarch64": "napplet-darwin-aarch64",
  "darwin-x86_64": "napplet-darwin-x86_64",
  "linux-aarch64": "napplet-linux-aarch64",
  "linux-x86_64": "napplet-linux-x86_64",
  "windows-x86_64": "napplet-windows-x86_64.exe",
};

/** Replace a standalone CLI with a checksum-verified newer stable release. */
export async function updateStandalone(
  executable: string,
  version: string,
  fetcher = fetch,
): Promise<string> {
  const asset = PLATFORM_ASSET[`${Deno.build.os}-${Deno.build.arch}`];
  if (!asset) throw new Error("The stable napplet release does not support this platform.");

  const destination = await Deno.realPath(executable);
  const previous = await fileDigest(destination);
  const sums = await (await download(fetcher, "SHA256SUMS")).text();
  const expected = checksumFor(sums, asset);
  if (previous === expected) return `napplet ${version} is already up to date.`;

  const windows = Deno.build.os === "windows";
  const staged = await Deno.makeTempFile({
    dir: dirname(destination),
    prefix: ".napplet-update-",
    suffix: windows ? ".exe" : "",
  });
  let handedOff = false;
  try {
    await stageRelease(fetcher, asset, staged, expected);
    if (!windows) {
      const { mode } = await Deno.stat(destination);
      await Deno.chmod(staged, (mode ?? 0o755) & 0o777);
    }
    const next = await installedVersion(staged);
    const result = compareVersions(next, version);
    if (result === 0) return `napplet ${version} is already up to date.`;
    if (result < 0) {
      return `napplet ${version} is newer than stable (${next}); keeping this installation.`;
    }

    if (windows) {
      replaceAfterExit(Deno.pid, staged, destination, previous, next).unref();
      handedOff = true;
      return `napplet ${next} is verified and will be installed when this process exits.`;
    }
    if (await fileDigest(destination) !== previous) {
      throw new Error(
        "The running installation changed during the update. Run napplet update again.",
      );
    }
    await Deno.rename(staged, destination);
    return `Updated napplet ${version} to ${next} at ${destination}.`;
  } finally {
    if (!handedOff) await Deno.remove(staged).catch(() => {/* Already renamed or unavailable. */});
  }
}

async function download(fetcher: typeof fetch, name: string): Promise<Response> {
  const response = await fetcher(new URL(name, RELEASE), { signal: AbortSignal.timeout(120_000) });
  if (response.ok && response.body) return response;
  await response.body?.cancel();
  throw new Error(
    `Could not download ${name} from the stable napplet release (HTTP ${response.status}).`,
  );
}

function checksumFor(sums: string, asset: string): string {
  const entries = sums.split(/\r?\n/).map((line) => /^([0-9a-f]{64})\s+\*?(\S+)$/i.exec(line));
  const matches = entries.filter((entry) => entry?.[2] === asset);
  if (matches.length !== 1) throw new Error(`Expected one valid SHA256SUMS entry for ${asset}.`);
  return matches[0]![1]!.toLowerCase();
}

async function stageRelease(
  fetcher: typeof fetch,
  asset: string,
  staged: string,
  expected: string,
): Promise<void> {
  const response = await download(fetcher, asset);
  const file = await Deno.open(staged, { write: true, truncate: true });
  await response.body!.pipeTo(file.writable);
  if (await fileDigest(staged) !== expected) {
    throw new Error(
      `Checksum verification failed for ${asset}. The existing installation was kept.`,
    );
  }
}

async function fileDigest(path: string): Promise<string> {
  const hash = createHash("sha256");
  const file = await Deno.open(path);
  for await (const chunk of file.readable) hash.update(chunk);
  return hash.digest("hex");
}

async function installedVersion(path: string): Promise<string> {
  const { code, stdout } = await new Deno.Command(path, {
    args: ["--version"],
    stdin: "null",
    stdout: "piped",
    stderr: "piped",
    signal: AbortSignal.timeout(15_000),
  }).output();
  const match = /^napplet (\d+\.\d+\.\d+)$/.exec(new TextDecoder().decode(stdout).trim());
  if (code !== 0 || !match) {
    throw new Error("The verified release binary did not report a stable napplet version.");
  }
  return match[1]!;
}

function compareVersions(next: string, current: string): number {
  const [major, minor, patch] = next.split(".").map(Number);
  const [oldMajor, oldMinor, oldPatch] = current.split(".").map(Number);
  return major! - oldMajor! || minor! - oldMinor! || patch! - oldPatch!;
}
