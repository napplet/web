import { updateStandalone } from "./update-standalone.ts";

interface UpdateInstallation {
  officialStandalone?: boolean;
  moduleUrl: string;
  version: string;
}

const DENO_REINSTALL =
  "deno install --global --force --reload --allow-read --allow-write --allow-run --allow-env --allow-net --name napplet jsr:@napplet/cli/cli";

/** Update the release binary or print instructions for the active installation. */
export async function commandUpdate(
  args: readonly string[],
  install: UpdateInstallation,
): Promise<number> {
  if (args.length) {
    console.error("Usage: napplet update");
    return 2;
  }
  if (install.officialStandalone) {
    console.log(await updateStandalone(Deno.execPath(), install.version));
  } else if (isJsrEntrypoint(install.moduleUrl)) {
    console.log(
      `This napplet runs from Deno/JSR. To update a global install, run:\n\n${DENO_REINSTALL}\n\nReuse your original --root or DENO_INSTALL_ROOT and --name if you set them.`,
    );
  } else {
    console.log(
      "This napplet is not an official standalone or JSR install. Update it through its original installation method. For a source checkout, pull the latest code and rebuild if needed.",
    );
  }
  return 0;
}

function isJsrEntrypoint(moduleUrl: string): boolean {
  const url = new URL(moduleUrl);
  if (url.protocol === "jsr:") return /^@napplet\/cli(?:@[^/]+)?\/cli$/.test(url.pathname);
  return url.origin === "https://jsr.io" &&
    /^\/@napplet\/cli\/[^/]+\/src\/cli\.ts$/.test(url.pathname);
}
