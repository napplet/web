/**
 * Reproducible napplet builds: the same source yields the same artifact bytes.
 *
 * Local tooling only. NIP-5D identifies an artifact by the hash of `/index.html`;
 * how those bytes get built is not part of the protocol, and nothing here is
 * recorded in the artifact or its manifest.
 *
 * @module
 */

import { basename, dirname, isAbsolute, join, relative, resolve, SEPARATOR } from "@std/path";
import { ensureManagedNode, managedPackageCommand } from "./managed-node.ts";
import type { ResolvedCommand } from "./package-runner.ts";
import { type CommandOptions, type CommandRunner, runCommand } from "./process.ts";

/** pnpm used when `package.json` has no `packageManager` field. */
const DEFAULT_PNPM_VERSION = "10.8.0";

/** Never part of the source in a directory that is not a git checkout. */
const UNCOPIED = new Set([".git", "node_modules", ".pnpm-store", ".turbo", "coverage"]);

/**
 * Host variables a build may see. Everything else, including `VITE_*`, is
 * dropped so that one machine's shell cannot change the artifact.
 */
const HOST_ENV = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "TMPDIR",
  "TEMP",
  "TMP",
  "SYSTEMROOT",
  "SystemRoot",
  "COMSPEC",
  "ComSpec",
  "PATHEXT",
  "XDG_CACHE_HOME",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "PNPM_HOME",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
];

/** A supported package manager, identified by the project's lockfile. */
export interface PackageManager {
  name: "npm" | "pnpm";
  /** Exact pnpm version; npm is the one bundled with the pinned Node. */
  version?: string;
}

/** Pinned tools used for one build. */
export interface BuildToolchain {
  /** Node version the build runs on. */
  node: string;
  /** Command that runs the package manager. */
  command: ResolvedCommand;
}

/** Inputs to {@link buildNapplet}. */
export interface BuildOptions {
  /** Project directory holding `package.json`. */
  directory?: string;
  /** Build output directory, relative to the project. */
  outDir?: string;
  /** Build twice and require both artifacts to match. */
  check?: boolean;
  /** Process adapter for the install and build steps. */
  runner?: CommandRunner;
  /** Toolchain provider, replaced in tests. */
  toolchain?: (manager: PackageManager) => Promise<BuildToolchain>;
  /** Receives progress, warnings and build output. */
  log?: (message: string) => void;
}

/** What was built, and from what. */
export interface BuildResult {
  /** Lowercase-hex sha256 of the built `index.html`. */
  sha256: string;
  /** Absolute path of the built `index.html`. */
  artifact: string;
  /** `git` when built from committed files, `directory` when copied. */
  source: "git" | "directory";
  /** Commit that was built, for git sources that have one. */
  commit?: string;
  /** Node version the build ran on. */
  node: string;
  /** Package manager that installed the lockfile. */
  packageManager: string;
}

interface Source {
  kind: "git" | "directory";
  /** Real path of the tree that is exported. */
  root: string;
  /** Project path inside the tree; empty at its top. */
  project: string;
  commit?: string;
}

/**
 * Build a napplet from a clean copy of its source with pinned tools.
 *
 * Git checkouts build the committed files with LF line endings, so ignored and
 * untracked files cannot leak into the artifact. Other directories are copied
 * without `node_modules`, the output directory and `*.local` files.
 *
 * @param options Project, output directory and process adapters.
 * @returns Artifact hash and the inputs that produced it.
 * @example await buildNapplet({ directory: "./my-napplet" })
 */
export async function buildNapplet(options: BuildOptions = {}): Promise<BuildResult> {
  const log = options.log ?? ((message: string) => console.error(message));
  const directory = await Deno.realPath(resolve(options.directory ?? "."));
  const out = resolve(directory, options.outDir ?? "dist");
  const outPath = relative(directory, out);
  if (!outPath || outPath === ".." || outPath.startsWith(`..${SEPARATOR}`) || isAbsolute(outPath)) {
    throw new Error(`--out must name a directory inside the project: ${options.outDir}`);
  }
  await assertReplaceable(out);
  const source = await findSource(directory, outPath, log);

  const first = await buildOnce(source, outPath, options, log);
  try {
    if (options.check) {
      const second = await buildOnce(source, outPath, options, log);
      await Deno.remove(second.temp, { recursive: true });
      if (second.sha256 !== first.sha256) {
        throw new Error(
          `Build is not reproducible: two builds of the same source produced ${first.sha256} and ${second.sha256}. Look for timestamps, random values or network reads in the build.`,
        );
      }
    }
    await Deno.remove(out, { recursive: true }).catch(ignoreNotFound);
    await copyTree(join(first.temp, source.project, outPath), out, () => true);
  } finally {
    await Deno.remove(first.temp, { recursive: true });
  }

  return {
    sha256: first.sha256,
    artifact: join(out, "index.html"),
    source: source.kind,
    commit: source.commit,
    node: first.node,
    packageManager: first.packageManager,
  };
}

/** The output directory is replaced, so refuse one that does not look like a build. */
async function assertReplaceable(out: string): Promise<void> {
  try {
    const names: string[] = [];
    for await (const entry of Deno.readDir(out)) names.push(entry.name);
    if (names.length && !names.includes("index.html")) {
      throw new Error(`Refusing to replace ${out}: it is not empty and has no index.html`);
    }
  } catch (error) {
    ignoreNotFound(error);
  }
}

async function git(cwd: string, ...args: string[]): Promise<string | undefined> {
  try {
    const result = await runCommand("git", args, cwd);
    return result.code === 0 ? result.stdout.trim() : undefined;
  } catch (error) {
    ignoreNotFound(error);
    return undefined;
  }
}

async function findSource(
  directory: string,
  outPath: string,
  log: (message: string) => void,
): Promise<Source> {
  if (!await exists(join(directory, "package.json"))) {
    throw new Error(`No package.json in ${directory}. Run napplet build in a napplet project.`);
  }
  const top = await git(directory, "rev-parse", "--show-toplevel");
  // A project that is merely located inside someone else's repository is not tracked by it.
  if (
    top && await git(directory, "ls-files", "--error-unmatch", "--", "package.json") !== undefined
  ) {
    const root = await Deno.realPath(top);
    const project = relative(root, directory);
    const output = join(project, outPath).replaceAll(SEPARATOR, "/");
    const changed = await git(
      root,
      "status",
      "--porcelain",
      "--untracked-files=no",
      "--",
      ".",
      `:(exclude)${output}`,
    );
    if (changed === undefined) {
      throw new Error("git status failed; cannot tell which source to build");
    }
    if (changed) {
      throw new Error(
        `Commit or stash these changes first; a hash is only reproducible from committed source:\n${changed}`,
      );
    }
    const untracked = await git(
      directory,
      "ls-files",
      "--others",
      "--exclude-standard",
      "--",
      ".",
      `:(exclude)${outPath.replaceAll(SEPARATOR, "/")}`,
    );
    if (untracked) log(`Warning: untracked files are not part of the build:\n${untracked}`);
    return { kind: "git", root, project, commit: await git(root, "rev-parse", "--verify", "HEAD") };
  }
  const root = await workspaceRoot(directory);
  await warnAboutEnvFiles(directory, log);
  return { kind: "directory", root, project: relative(root, directory) };
}

/** Vite reads these into the artifact, and templates usually gitignore them. */
async function warnAboutEnvFiles(directory: string, log: (message: string) => void): Promise<void> {
  const names: string[] = [];
  for await (const entry of Deno.readDir(directory)) {
    if (/^\.env(\..+)?$/.test(entry.name) && !/\.(local|example)$/.test(entry.name)) {
      names.push(entry.name);
    }
  }
  if (names.length) {
    log(
      `Warning: ${
        names.sort().join(", ")
      } is part of this build. Ship it with the source, or others will get a different hash.`,
    );
  }
}

/** Without git, the tree is the project, or the workspace above it that holds its lockfile. */
async function workspaceRoot(directory: string): Promise<string> {
  if (await lockfileManager(directory)) return directory;
  for (let current = dirname(directory); current !== dirname(current); current = dirname(current)) {
    if (!await lockfileManager(current)) continue;
    const manifest = await readJson(join(current, "package.json"));
    if (manifest?.workspaces || await exists(join(current, "pnpm-workspace.yaml"))) return current;
  }
  return directory;
}

async function lockfileManager(directory: string): Promise<PackageManager["name"] | undefined> {
  if (await exists(join(directory, "pnpm-lock.yaml"))) return "pnpm";
  if (await exists(join(directory, "package-lock.json"))) return "npm";
  return undefined;
}

async function exportSource(source: Source, outPath: string, target: string): Promise<void> {
  if (source.kind === "git") {
    const result = await runCommand("git", [
      "-c",
      "core.autocrlf=false",
      "-c",
      "core.eol=lf",
      "checkout-index",
      "--all",
      "--force",
      `--prefix=${target}/`,
    ], source.root);
    if (result.code !== 0) {
      throw new Error(`Could not export the committed source: ${result.stderr}`);
    }
    return;
  }
  const output = join(source.root, source.project, outPath);
  await copyTree(source.root, target, (path) => {
    const name = basename(path);
    return path !== output && !UNCOPIED.has(name) && !name.endsWith(".local");
  });
}

async function copyTree(
  from: string,
  to: string,
  include: (path: string) => boolean,
): Promise<void> {
  await Deno.mkdir(to, { recursive: true });
  for await (const entry of Deno.readDir(from)) {
    const path = join(from, entry.name);
    if (!include(path)) continue;
    const target = join(to, entry.name);
    if (entry.isDirectory) await copyTree(path, target, include);
    else if (entry.isSymlink) await Deno.symlink(await Deno.readLink(path), target);
    else await Deno.copyFile(path, target);
  }
}

/** Resolve the lockfile's directory and the package manager that must install it. */
async function lockedInstall(
  tree: string,
  project: string,
): Promise<{ root: string; manager: PackageManager }> {
  for (let current = project;; current = dirname(current)) {
    const name = await lockfileManager(current);
    if (name === "npm") return { root: current, manager: { name } };
    if (name === "pnpm") {
      return { root: current, manager: { name, version: await pnpmVersion(current, project) } };
    }
    if (current === tree) break;
  }
  throw new Error(
    "No pnpm-lock.yaml or package-lock.json in the source. Commit a lockfile: without one, two installs can resolve different dependencies.",
  );
}

async function pnpmVersion(root: string, project: string): Promise<string> {
  for (const directory of [project, root]) {
    const declared = (await readJson(join(directory, "package.json")))?.packageManager;
    if (typeof declared !== "string") continue;
    const version = /^pnpm@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+.*)?$/.exec(declared)?.[1];
    if (!version) {
      throw new Error(`packageManager is ${declared}, but the lockfile is pnpm-lock.yaml`);
    }
    return version;
  }
  return DEFAULT_PNPM_VERSION;
}

async function managedToolchain(manager: PackageManager): Promise<BuildToolchain> {
  const node = await ensureManagedNode();
  const version = await runCommand(node.executable, ["--version"]);
  const command = manager.name === "pnpm"
    ? await managedPackageCommand(`pnpm@${manager.version}`, "bin/pnpm.cjs")
    : { command: node.executable, args: [node.npmCli], env: node.env };
  return { node: version.stdout.trim().replace(/^v/, ""), command };
}

function buildEnv(toolEnv: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = {};
  for (const name of HOST_ENV) {
    const value = Deno.env.get(name);
    if (value !== undefined) env[name] = value;
  }
  return { ...env, ...toolEnv, CI: "true", TZ: "UTC", LANG: "C.UTF-8", LC_ALL: "C.UTF-8" };
}

async function buildOnce(
  source: Source,
  outPath: string,
  options: BuildOptions,
  log: (message: string) => void,
): Promise<{ temp: string; sha256: string; node: string; packageManager: string }> {
  // Real path: a symlinked temp directory (macOS) would leak its random name into relative paths.
  const temp = await Deno.realPath(await Deno.makeTempDir({ prefix: "napplet-build-" }));
  try {
    await exportSource(source, outPath, temp);
    const project = join(temp, source.project);
    const scripts = (await readJson(join(project, "package.json")))?.scripts as
      | Record<string, unknown>
      | undefined;
    if (!scripts?.build) throw new Error('package.json needs a "build" script');
    const { root, manager } = await lockedInstall(temp, project);
    const toolchain = await (options.toolchain ?? managedToolchain)(manager);
    const label = manager.version ? `${manager.name}@${manager.version}` : manager.name;
    const env = buildEnv(toolchain.command.env);
    const run = async (args: string[], settings: CommandOptions): Promise<void> => {
      const result = await (options.runner ?? runCommand)(
        toolchain.command.command,
        [...toolchain.command.args, ...args],
        { ...settings, clearEnv: true },
      );
      const output = `${result.stdout}${result.stderr}`.trimEnd();
      if (result.code !== 0) {
        throw new Error(`${label} ${args.join(" ")} failed (${result.code}):\n${output}`);
      }
      if (output) log(output);
    };

    log(`Installing the lockfile with ${label} on Node ${toolchain.node}...`);
    // NODE_ENV is set for the build only: during install it would skip devDependencies.
    await run(manager.name === "pnpm" ? ["install", "--frozen-lockfile"] : ["ci"], {
      cwd: root,
      env,
    });
    const member = relative(root, project).replaceAll(SEPARATOR, "/");
    const production = { ...env, NODE_ENV: "production" };
    if (member && manager.name === "pnpm") {
      // In a workspace, build the project's workspace dependencies first.
      await run(["--filter", `{./${member}}...`, "run", "build"], { cwd: root, env: production });
    } else {
      await run(["run", "build"], { cwd: project, env: production });
    }

    let artifact: Uint8Array<ArrayBuffer>;
    try {
      artifact = await Deno.readFile(join(project, outPath, "index.html"));
    } catch (error) {
      ignoreNotFound(error);
      throw new Error(
        `The build produced no ${join(outPath, "index.html")}. Pass --out if it writes elsewhere.`,
      );
    }
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", artifact));
    const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return { temp, sha256, node: toolchain.node, packageManager: label };
  } catch (error) {
    await Deno.remove(temp, { recursive: true });
    throw error;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await Deno.stat(path);
    return true;
  } catch (error) {
    ignoreNotFound(error);
    return false;
  }
}

async function readJson(path: string): Promise<Record<string, unknown> | undefined> {
  try {
    return JSON.parse(await Deno.readTextFile(path));
  } catch (error) {
    ignoreNotFound(error);
    return undefined;
  }
}

function ignoreNotFound(error: unknown): void {
  if (!(error instanceof Deno.errors.NotFound)) throw error;
}
