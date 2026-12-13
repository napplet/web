import { commandBuild } from "../src/build-command.ts";
import { buildNapplet, type BuildOptions } from "../src/build.ts";
import { joinPath } from "../src/path.ts";
import { type CommandOptions, runCommand } from "../src/process.ts";
import { assert, assertEquals, withTempDir } from "./assert.ts";

interface Call {
  args: string[];
  options: CommandOptions;
}

/** A toolchain whose "build" concatenates the exported source files into dist/index.html. */
function fakeTools(
  stamp = () => "",
): Required<Pick<BuildOptions, "runner" | "toolchain" | "log">> & {
  calls: Call[];
  logs: string[];
} {
  const calls: Call[] = [];
  const logs: string[] = [];
  return {
    calls,
    logs,
    log: (message) => logs.push(message),
    toolchain: () =>
      Promise.resolve({ node: "22.0.0", command: { command: "pm", args: [], env: {} } }),
    runner: async (_command, args, options) => {
      const settings = options as CommandOptions;
      calls.push({ args, options: settings });
      if (args.includes("build")) {
        // A workspace build runs at the root and names the member in its filter.
        const member = args[0] === "--filter" ? args[1].replace(/^\{\.\/|\}\.\.\.$/g, "") : "";
        const cwd = joinPath(settings.cwd!, member || ".");
        let html = await Deno.readTextFile(joinPath(cwd, "index.html"));
        for await (const entry of Deno.readDir(cwd)) {
          if (entry.name === ".env.local" || entry.name === "extra.txt") html += entry.name;
        }
        await Deno.mkdir(joinPath(cwd, "dist"), { recursive: true });
        await Deno.writeTextFile(joinPath(cwd, "dist", "index.html"), html + stamp());
      }
      return { code: 0, stdout: "", stderr: "" };
    },
  };
}

async function writeProject(dir: string): Promise<void> {
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(
    joinPath(dir, "package.json"),
    '{"packageManager":"pnpm@10.8.0","scripts":{"build":"vite build"}}',
  );
  await Deno.writeTextFile(joinPath(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  await Deno.writeTextFile(joinPath(dir, "index.html"), "<p>\nhello\n</p>\n");
  await Deno.writeTextFile(joinPath(dir, ".gitignore"), "dist\n*.local\n");
}

async function git(cwd: string, ...args: string[]): Promise<void> {
  const result = await runCommand("git", [
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.invalid",
    "-c",
    "commit.gpgsign=false",
    ...args,
  ], cwd);
  assert(result.code === 0, result.stderr);
}

async function commit(dir: string): Promise<void> {
  await git(dir, "init", "--quiet");
  await git(dir, "add", "-A");
  await git(dir, "commit", "--quiet", "-m", "source");
}

Deno.test("build hashes the same for a CRLF checkout with local files as for the source", async () => {
  await withTempDir(async (dir) => {
    const origin = joinPath(dir, "origin");
    await writeProject(origin);
    await commit(origin);
    const clone = joinPath(dir, "clone");
    await git(dir, "-c", "core.autocrlf=true", "clone", "--quiet", origin, clone);
    await git(clone, "config", "core.autocrlf", "true");
    assert((await Deno.readTextFile(joinPath(clone, "index.html"))).includes("\r\n"));
    await Deno.writeTextFile(joinPath(clone, ".env.local"), "VITE_API=mine\n");
    await Deno.writeTextFile(joinPath(clone, "extra.txt"), "untracked");

    const tools = fakeTools();
    const original = await buildNapplet({ ...fakeTools(), directory: origin });
    const copy = await buildNapplet({ ...tools, directory: clone });

    assertEquals(copy.sha256, original.sha256);
    assertEquals(copy.source, "git");
    assertEquals(copy.commit, original.commit);
    assert(tools.logs.some((line) => line.includes("extra.txt")), "untracked files are reported");
    assertEquals(await Deno.readTextFile(copy.artifact), "<p>\nhello\n</p>\n");
  });
});

Deno.test("build installs the frozen lockfile and hides the host environment", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    Deno.env.set("VITE_API", "shell");
    const tools = fakeTools();
    try {
      await buildNapplet({ ...tools, directory: dir });
    } finally {
      Deno.env.delete("VITE_API");
    }

    assertEquals(tools.calls.map((call) => call.args), [["install", "--frozen-lockfile"], [
      "run",
      "build",
    ]]);
    for (const { options } of tools.calls) {
      assertEquals(options.clearEnv, true);
      assertEquals(options.env?.VITE_API, undefined);
      assertEquals(options.env?.TZ, "UTC");
    }
    assertEquals(tools.calls.map((call) => call.options.env?.NODE_ENV), [undefined, "production"]);
  });
});

Deno.test("build refuses uncommitted changes to tracked files", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    await commit(dir);
    await Deno.writeTextFile(joinPath(dir, "index.html"), "changed");

    const error = await buildNapplet({ ...fakeTools(), directory: dir }).catch((e: Error) => e);
    assert(error instanceof Error && error.message.includes("index.html"), String(error));
  });
});

Deno.test("build without git ignores *.local files and reaches the workspace lockfile", async () => {
  await withTempDir(async (dir) => {
    const app = joinPath(dir, "apps", "one");
    await writeProject(app);
    await Deno.rename(joinPath(app, "pnpm-lock.yaml"), joinPath(dir, "pnpm-lock.yaml"));
    await Deno.writeTextFile(joinPath(dir, "pnpm-workspace.yaml"), "packages: ['apps/*']\n");
    await Deno.writeTextFile(joinPath(app, ".env.local"), "VITE_API=mine\n");
    await Deno.writeTextFile(joinPath(app, ".env.production"), "VITE_API=theirs\n");

    const tools = fakeTools();
    const result = await buildNapplet({ ...tools, directory: app });

    assertEquals(result.source, "directory");
    assert(
      tools.logs.some((line) => line.startsWith("Warning: .env.production ")),
      "env files are reported",
    );
    assertEquals(await Deno.readTextFile(result.artifact), "<p>\nhello\n</p>\n");
    assertEquals(tools.calls[1].args, ["--filter", "{./apps/one}...", "run", "build"]);
  });
});

Deno.test("build --check fails when two builds differ", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    let builds = 0;
    const error = await buildNapplet({
      ...fakeTools(() => String(builds++)),
      directory: dir,
      check: true,
    })
      .catch((e: Error) => e);
    assert(error instanceof Error && error.message.includes("not reproducible"), String(error));
  });
});

Deno.test("build requires a lockfile", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    await Deno.remove(joinPath(dir, "pnpm-lock.yaml"));
    const error = await buildNapplet({ ...fakeTools(), directory: dir }).catch((e: Error) => e);
    assert(error instanceof Error && error.message.includes("lockfile"), String(error));
  });
});

Deno.test("build will not replace a directory that is not a build", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    await Deno.mkdir(joinPath(dir, "src"));
    await Deno.writeTextFile(joinPath(dir, "src", "main.ts"), "keep");

    for (const outDir of ["src", ".", ".."]) {
      const error = await buildNapplet({ ...fakeTools(), directory: dir, outDir }).catch((
        e: Error,
      ) => e);
      assert(error instanceof Error, outDir);
    }
    assertEquals(await Deno.readTextFile(joinPath(dir, "src", "main.ts")), "keep");
  });
});

Deno.test("build --expect exits 1 on a different hash", async () => {
  await withTempDir(async (dir) => {
    await writeProject(dir);
    const log = console.log;
    const error = console.error;
    console.log = console.error = () => {};
    try {
      const { sha256 } = await buildNapplet({ ...fakeTools(), directory: dir });
      assertEquals(await commandBuild([dir, "--expect", sha256], fakeTools()), 0);
      assertEquals(await commandBuild([dir, "--expect", "0".repeat(64)], fakeTools()), 1);
    } finally {
      console.log = log;
      console.error = error;
    }
  });
});
