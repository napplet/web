#!/usr/bin/env -S deno run --allow-read --allow-write --allow-run --allow-env --allow-net

/**
 * Executable entrypoint for the `napplet` command.
 *
 * @module
 */

import type { ConfigMigrationOptions } from "./config-migration.ts";
import { migrateCommandConfig, parseCommand, type ParsedArgs } from "./cli-args.ts";
import { createDebugReport } from "./debug.ts";
import { discoverNapplets, discoverProjectNapplets, findNappletProjects, hasNappletConfig } from "./discover.ts";
import { collectFlags, first } from "./flags.ts";
import { commandGuide } from "./guide.ts";
import { commandKeys } from "./keys-command.ts";
import { commandMigrate } from "./migrate-command.ts";
import { selectManifestFormat } from "./manifest-format.ts";
import { isTerminalOutput } from "./output.ts";
import { PromptCancelledError } from "./prompt.ts";
import { canPrompt, resolveInteraction, withInteraction } from "./interaction.ts";
import { decorateReport, paint, renderBanner } from "./terminal.ts";
import { runCommand, splitCommand } from "./process.ts";
import { closeProxy, configureProxy, PROXY_COMMANDS } from "./network.ts";
import { resolveSigningMethod } from "./signing.ts";
import type { DeploySelection } from "./types.ts";
import cliMetadata from "../deno.json" with { type: "json" };
import { managedPackageCommand } from "./managed-node.ts";
import { runPackageCli, resolveConformanceCommand, resolvePajaArgs, type ResolvedCommand } from "./package-runner.ts";
import { commandInit, loadProjectConfig } from "./config-command.ts";
import { commandDeploy } from "./deploy-command.ts";
import { commandHelp, HELP } from "./help.ts";
import { commandUpdate } from "./update-command.ts";
import { commandWasm } from "./wasm-command.ts";
export { loadDeployConfig } from "./config-command.ts";
export type { DeployConfigLoaderOptions } from "./config-command.ts";
export { runPackageCli, resolveConformanceCommand, resolvePajaArgs } from "./package-runner.ts";
export type { PackageCliRunOptions, ResolvedCommand } from "./package-runner.ts";

/** Callable adapter for a maintained package CLI. */
export type PackageCliRunner = (args: readonly string[]) => number | Promise<number>;

/** Optional maintained-package runners used by standalone builds. */
export interface CliMainOptions {
  runCreate?: PackageCliRunner;
  runScreenshot?: PackageCliRunner;
  runWasm?: PackageCliRunner;
  configMigration?: ConfigMigrationOptions;
  /** Set by the standalone release entrypoint for official builds. */
  officialStandalone?: boolean;
}

/**
 * Run the CLI command dispatcher.
 *
 * @param argv Command-line arguments, excluding executable name.
 * @param options Maintained-package runner overrides for standalone builds.
 * @returns Process exit code.
 */
export async function main(argv = Deno.args, options: CliMainOptions = {}): Promise<number> {
  const separator = argv.indexOf("--");
  const own = separator < 0 ? argv : argv.slice(0, separator);
  const passthrough = separator < 0 ? [] : argv.slice(separator);
  const switches = new Set(["-i", "--non-interactive", "--no-color"]);
  const parsed = parseCommand([...own.filter((arg) => !switches.has(arg)), ...passthrough]);
  if (["version", "--version", "-v"].includes(parsed.command)) return await dispatch(parsed, options);
  const policy = resolveInteraction({
    nonInteractive: own.includes("-i") || own.includes("--non-interactive"),
    noColor: own.includes("--no-color"),
    json: own.includes("--json") || ["debug", "discover", "migrate"].includes(parsed.command),
  });
  return await withInteraction(policy, () => {
    if (isTerminalOutput() && !own.includes("--json") && !["debug", "discover", "migrate"].includes(parsed.command)) {
      console.log(renderBanner(cliMetadata.version));
    }
    return dispatch(parsed, {
      ...options,
      configMigration: {
        ...options.configMigration,
        interactive: own.includes("-i") || own.includes("--non-interactive") || own.includes("--json")
          ? false
          : options.configMigration?.interactive ?? policy.interactive,
      },
    });
  });
}

async function dispatch(parsed: ParsedArgs, options: CliMainOptions): Promise<number> {
  try {
    const own = parsed.rest.slice(0, parsed.rest.indexOf("--") < 0 ? undefined : parsed.rest.indexOf("--"));
    if (own.includes("--help") || own.includes("-h")) {
      console.log(decorateReport(commandHelp(parsed.command)));
      return 0;
    }
    configureProxy(proxyFor(parsed, own));
    try {
      await migrateCommandConfig(parsed, options.configMigration);
      return await route(parsed, options);
    } finally {
      closeProxy();
    }
  } catch (error) {
    console.error(paint(error instanceof Error ? error.message : String(error), "error"));
    return error instanceof PromptCancelledError ? 130 : 1;
  }
}

/**
 * Read `--proxy` for a command that reaches Blossom servers or relays.
 * @param parsed Parsed command.
 * @param own Command arguments before any `--` passthrough.
 * @returns The proxy URL, or undefined when none was given.
 * @example proxyFor(parseCommand(["deploy", "--proxy", "socks5h://127.0.0.1:9050"]), ["--proxy", "socks5h://127.0.0.1:9050"])
 */
export function proxyFor(parsed: ParsedArgs, own: string[]): string | undefined {
  if (!own.includes("--proxy")) return undefined;
  const scope = parsed.command === "keys" ? `keys ${parsed.rest[0]}` : parsed.command;
  if (!(PROXY_COMMANDS as readonly string[]).includes(scope)) {
    throw new Error(`--proxy applies only to commands that reach Blossom servers or relays: ${PROXY_COMMANDS.join(", ")}.`);
  }
  const values = collectFlags(own).values.get("proxy") ?? [];
  if (values.length > 1) throw new Error("Pass --proxy once.");
  return values[0];
}

async function route(parsed: ParsedArgs, options: CliMainOptions): Promise<number> {
  switch (parsed.command) {
    case "version":
    case "--version":
    case "-v":
      console.log(`napplet ${cliMetadata.version}`);
      return 0;
    case "help":
    case "--help":
    case "-h":
      console.log(decorateReport(HELP));
      return 0;
    case "migrate":
      return await commandMigrate(parsed.rest);
    case "update":
      return await commandUpdate(parsed.rest, {
        officialStandalone: options.officialStandalone,
        moduleUrl: import.meta.url,
        version: cliMetadata.version,
      });
    case "init":
      return await commandInit(parsed.rest);
    case "guide":
      return commandGuide();
    case "create":
      return await (options.runCreate ?? ((args) => runPackageCli("@napplet/boilerplate", args)))(
        canPrompt() ? parsed.rest : [...parsed.rest, "--yes"],
      );
    case "screenshot":
      return await (options.runScreenshot ?? ((args) => runPackageCli("@napplet/conformance-cli", args)))(parsed.rest);
    case "discover":
      return await commandDiscover(parsed.rest);
    case "deploy":
      return await commandDeploy(parsed.rest, options.runScreenshot);
    case "debug":
      return await commandDebug(parsed.rest);
    case "keys":
      return await commandKeys(parsed.rest, HELP);
    case "conformance":
      return await commandConformance(parsed.rest);
    case "paja":
      return await commandPaja(parsed.rest);
    case "wasm":
      return await (options.runWasm ?? commandWasm)(parsed.rest);
    default:
      console.error(`Unknown command: ${parsed.command}\n`);
      console.error(HELP);
      return 2;
  }
}

async function commandDiscover(argv: string[]): Promise<number> {
  const flags = collectFlags(argv);
  if (!flags.values.has("config") && !await hasNappletConfig()) {
    // No project here: list every project below, each resolved from its own config.
    const projects = await findNappletProjects();
    if (!projects.length) {
      throw new Error("No .napplet config here or in any subdirectory. Run: napplet init");
    }
    const { candidates, unbuilt, errors } = await discoverProjectNapplets(projects);
    for (const project of unbuilt) {
      console.error(`${project.configPath}: no built index.html in its sourceDir; build it first.`);
    }
    for (const error of errors) console.error(error);
    console.log(JSON.stringify(candidates, null, 2));
    return errors.length ? 1 : 0;
  }
  const config = await loadProjectConfig(flags);
  const candidates = await discoverNapplets(config, { traverse: flags.boolean.has("all") });
  console.log(JSON.stringify(candidates, null, 2));
  return 0;
}

async function commandDebug(argv: string[]): Promise<number> {
  const flags = collectFlags(argv);
  // Debug emits JSON non-interactively: never prompt; reject bad values before config load.
  const format = selectManifestFormat(first(flags.values.get("format")));
  const config = await loadProjectConfig(flags);
  const selection: Partial<DeploySelection> = {
    root: flags.boolean.has("root") ? true : undefined,
    names: flags.values.get("name"),
    snapshot: flags.boolean.has("snapshot") ? true : undefined,
  };
  const signing = resolveSigningMethod(config, {
    sec: first(flags.values.get("sec")),
    promptSec: flags.boolean.has("prompt-sec"),
  });
  const report = await createDebugReport(config, {
    configPath: first(flags.values.get("config")),
    traverse: flags.boolean.has("all"),
    selection,
    signing,
    format,
  });
  console.log(JSON.stringify(report, null, 2));
  if (report.manifests.error) {
    console.error(`Manifest templates could not be built: ${report.manifests.error}`);
  }
  return 0;
}

async function commandConformance(argv: string[]): Promise<number> {
  const flags = collectFlags(argv);
  const config = await loadProjectConfig(flags);
  const candidates = await discoverNapplets(config, { traverse: flags.boolean.has("all") });
  const base = await resolveConformanceCommand(config.conformance?.command);
  const passthrough = flags.afterDoubleDash;
  for (const candidate of candidates) {
    const result = await runCommand(base.command, [...base.args, candidate.dir, ...passthrough], { env: base.env });
    Deno.stdout.writeSync(new TextEncoder().encode(result.stdout));
    Deno.stderr.writeSync(new TextEncoder().encode(result.stderr));
    if (result.code !== 0) return result.code;
  }
  return 0;
}

async function commandPaja(argv: string[]): Promise<number> {
  const flags = collectFlags(argv);
  const config = await loadProjectConfig(flags);
  const configured = config.paja?.command?.trim();
  const base: ResolvedCommand = !configured || configured === "kehto"
    ? await managedPackageCommand("@kehto/cli@0.7.0", "dist/index.js")
    : splitCommand(configured);
  const child = new Deno.Command(base.command, {
    args: [...base.args, "paja", ...resolvePajaArgs(flags.afterDoubleDash)],
    env: { ...base.env, ...(!canPrompt() ? { CI: "true" } : {}) }, stdin: canPrompt() ? "inherit" : "null", stdout: "inherit", stderr: "inherit",
  }).spawn();
  return (await child.status).code;
}


if (import.meta.main) {
  Deno.exit(await main());
}
