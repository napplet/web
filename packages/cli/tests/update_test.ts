import { createHash } from "node:crypto";
import { join } from "node:path";
import { main } from "../src/cli.ts";
import { commandUpdate } from "../src/update-command.ts";
import { updateStandalone } from "../src/update-standalone.ts";
import { assert, assertEquals, withTempDir } from "./assert.ts";

const hash = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const asset = `napplet-${Deno.build.os}-${Deno.build.arch}${
  Deno.build.os === "windows" ? ".exe" : ""
}`;

Deno.test("update is available without project configuration and handles help first", async () => {
  assertEquals(await main(["update", "--help"]), 0);
  assertEquals(await main(["update", "extra"]), 2);
  assertEquals(await main(["update"]), 0);
});

Deno.test("update prints Deno reinstall guidance for JSR sources", async () => {
  for (
    const moduleUrl of [
      "jsr:@napplet/cli/cli",
      "https://jsr.io/@napplet/cli/0.16.0/src/cli.ts",
    ]
  ) {
    const original = console.log;
    const messages: string[] = [];
    console.log = (message: string) => messages.push(message);
    try {
      assertEquals(await commandUpdate([], { moduleUrl, version: "0.16.0" }), 0);
    } finally {
      console.log = original;
    }
    const output = messages.join("\n");
    assert(output.includes("deno install --global --force --reload"));
    assert(output.includes("--name napplet jsr:@napplet/cli/cli"));
    assert(output.includes("--root"));
  }
});

Deno.test("standalone update skips a download when the current checksum matches", async () => {
  await withTempDir(async (dir) => {
    const binary = join(dir, "napplet");
    await Deno.writeTextFile(binary, "current");
    const matching: typeof fetch = (input) => {
      assert(String(input).endsWith("/napplet-cli/SHA256SUMS"));
      return Promise.resolve(new Response(`${hash("current")}  ${asset}\n`));
    };
    assertEquals(
      await updateStandalone(binary, "0.16.0", matching),
      "napplet 0.16.0 is already up to date.",
    );
  });
});

Deno.test("standalone update never replaces the executable after a failed download or checksum", async () => {
  await withTempDir(async (dir) => {
    const binary = join(dir, "napplet");
    await Deno.writeTextFile(binary, "current");
    for (
      const [payload, error] of [
        [() => new Response("missing", { status: 404 }), "HTTP 404"],
        [() => new Response("corrupt"), "Checksum verification failed"],
      ] as const
    ) {
      const fetchRelease: typeof fetch = (input) =>
        Promise.resolve(
          String(input).endsWith("/SHA256SUMS")
            ? new Response(`${hash("release")}  ${asset}\n`)
            : payload(),
        );
      await updateStandalone(binary, "0.16.0", fetchRelease).then(
        () => {
          throw new Error("Update unexpectedly succeeded");
        },
        (cause: Error) => assert(cause.message.includes(error), cause.message),
      );
      assertEquals(await Deno.readTextFile(binary), "current");
      assertEquals(Array.from(Deno.readDirSync(dir), (entry) => entry.name), ["napplet"]);
    }
  });
});

Deno.test({
  name: "standalone update replaces the invoked binary through a symlink and keeps its mode",
  ignore: Deno.build.os === "windows",
  async fn() {
    await withTempDir(async (dir) => {
      const binary = join(dir, "renamed napplet");
      const link = join(dir, "napplet");
      await Deno.writeTextFile(binary, "#!/bin/sh\nprintf 'napplet 0.16.0\\n'\n", { mode: 0o750 });
      await Deno.symlink(binary, link);

      for (const version of ["0.15.0", "0.16.0", "0.17.0"]) {
        const release = `#!/bin/sh\n# release build\nprintf 'napplet ${version}\\n'\n`;
        const fetchRelease: typeof fetch = (input) =>
          Promise.resolve(
            new Response(
              String(input).endsWith("/SHA256SUMS") ? `${hash(release)}  ${asset}\n` : release,
            ),
          );
        const output = await updateStandalone(link, "0.16.0", fetchRelease);
        assert(output.includes(version), output);
        const { stdout } = await new Deno.Command(link, { args: ["--version"] }).output();
        assertEquals(
          new TextDecoder().decode(stdout).trim(),
          `napplet ${version === "0.17.0" ? version : "0.16.0"}`,
        );
      }
      assertEquals((await Deno.stat(binary)).mode! & 0o777, 0o750);
      assert((await Deno.lstat(link)).isSymlink);
    });
  },
});

Deno.test({
  name: "Windows helper outlives and replaces the running executable",
  ignore: Deno.build.os !== "windows",
  async fn() {
    await withTempDir(async (dir) => {
      const binary = join(dir, "running napplet.exe");
      const stagedName = "staged napplet.exe";
      const staged = join(dir, stagedName);
      await Deno.copyFile(Deno.execPath(), binary);
      await Deno.writeTextFile(staged, "verified replacement");
      const previous = hash(await Deno.readFile(binary));
      const moduleUrl = new URL("../src/update-windows.ts", import.meta.url).href;
      const args = [staged, binary, previous, "0.17.0"].map((value) => JSON.stringify(value));
      const script = `import { replaceAfterExit } from ${JSON.stringify(moduleUrl)};
        replaceAfterExit(Deno.pid, ${args.join(", ")}).unref();
        if (!(await Deno.stat(${JSON.stringify(staged)})).isFile) Deno.exit(1);
        Deno.exit(0);`;
      const result = await new Deno.Command(binary, {
        args: ["eval", script],
        stdout: "piped",
        stderr: "piped",
        signal: AbortSignal.timeout(45_000),
      }).output();
      const decoder = new TextDecoder();
      const diagnostics = [
        `stdout: ${decoder.decode(result.stdout)}`,
        `stderr: ${decoder.decode(result.stderr)}`,
      ].join("\n");
      assertEquals(result.code, 0, diagnostics);

      // The detached helper may still own the staged file after the parent exits,
      // and its console output is not guaranteed to reach the parent's pipes.
      const deadline = Date.now() + 35_000;
      while (Array.from(Deno.readDirSync(dir)).some((entry) => entry.name === stagedName)) {
        assert(Date.now() < deadline, `Windows helper did not finish.\n${diagnostics}`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assertEquals(
        hash(await Deno.readFile(binary)),
        hash("verified replacement"),
        `Windows helper finished without installing the replacement.\n${diagnostics}`,
      );
    });
  },
});
