import { Buffer } from "node:buffer";
import { join } from "node:path";

// Windows can lock a running executable. Pass file paths as data and keep the
// staged file on the same volume so File.Replace can swap it after exit.
const REPLACE = `
$ErrorActionPreference = 'Stop'
$staged = $env:NAPPLET_UPDATE_STAGED
$destination = $env:NAPPLET_UPDATE_DESTINATION
try {
  $parent = Get-Process -Id $env:NAPPLET_UPDATE_PID -ErrorAction SilentlyContinue
  [Console]::WriteLine('ready')
  if ($parent -and -not $parent.WaitForExit(30000)) {
    throw 'napplet did not exit in time'
  }
  if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -ne $env:NAPPLET_UPDATE_PREVIOUS) {
    throw 'the installation changed during the update; run napplet update again'
  }
  [IO.File]::Replace($staged, $destination, [System.Management.Automation.Language.NullString]::Value)
} catch {
  [Console]::Error.WriteLine("Could not update napplet at \${destination}: $_")
  exit 1
} finally {
  Remove-Item -LiteralPath $staged -Force -ErrorAction SilentlyContinue
}
`;

/** Start the Windows replacement helper; it cannot swap files until the caller exits. */
export async function replaceAfterExit(
  pid: number,
  staged: string,
  destination: string,
  previous: string,
): Promise<void> {
  const systemRoot = Deno.env.get("SystemRoot") ?? "C:\\Windows";
  const helper = new Deno.Command(
    join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    {
      // unref() lets Deno exit, but only detaching keeps the helper outside its Windows job.
      detached: true,
      args: [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(REPLACE, "utf16le").toString("base64"),
      ],
      env: {
        NAPPLET_UPDATE_PID: String(pid),
        NAPPLET_UPDATE_STAGED: staged,
        NAPPLET_UPDATE_DESTINATION: destination,
        NAPPLET_UPDATE_PREVIOUS: previous,
      },
      stdin: "null",
      stdout: "piped",
      stderr: "piped",
    },
  ).spawn();
  const ready = helper.stdout.getReader();
  try {
    const { done, value } = await ready.read();
    if (done || !value?.length) {
      const error = await new Response(helper.stderr).text();
      throw new Error(`Could not start the Windows update helper: ${error.trim()}`);
    }
    helper.unref();
  } finally {
    ready.releaseLock();
  }
}
