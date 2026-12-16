/** `napplet build`: flags and report for {@link buildNapplet}. */
import { buildNapplet, type BuildOptions } from "./build.ts";
import { collectFlags, first } from "./flags.ts";

/**
 * Run the build command.
 * @param argv Command arguments.
 * @param options Process adapters, primarily for tests.
 * @returns 0, or 1 when `--expect` names a different hash.
 * @example await commandBuild(["--expect", sha256])
 */
export async function commandBuild(
  argv: string[],
  options: Pick<BuildOptions, "runner" | "toolchain" | "log"> = {},
): Promise<number> {
  const flags = collectFlags(argv);
  const expected = first(flags.values.get("expect"))?.toLowerCase();
  if (expected !== undefined && !/^[0-9a-f]{64}$/.test(expected)) {
    throw new Error("--expect takes a sha256: 64 hex characters");
  }
  if (flags.positional.length > 1) throw new Error("Pass at most one project directory.");
  const result = await buildNapplet({
    ...options,
    directory: flags.positional[0],
    outDir: first(flags.values.get("out")),
    check: flags.boolean.has("check"),
  });
  const matches = expected === undefined || result.sha256 === expected;
  if (flags.boolean.has("json")) {
    console.log(JSON.stringify({ ...result, ...(expected ? { expected, matches } : {}) }, null, 2));
  } else {
    console.log(`${result.sha256}  ${result.artifact}`);
    if (expected && matches) console.log("Matches the expected hash.");
  }
  if (!matches) console.error(`Hash mismatch: expected ${expected}, built ${result.sha256}`);
  return matches ? 0 : 1;
}
