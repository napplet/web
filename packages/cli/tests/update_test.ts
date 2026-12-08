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
  name: "Windows update replaces the running executable and keeps the previous binary",
  ignore: Deno.build.os !== "windows",
  async fn() {
    await withTempDir(async (dir) => {
      const binary = join(dir, "running napplet.exe");
      const staged = join(dir, "staged napplet.exe");
      await Deno.copyFile(Deno.execPath(), binary);
      await Deno.writeTextFile(staged, "verified replacement");
      const previous = hash(await Deno.readFile(binary));
      const moduleUrl = new URL("../src/update-windows.ts", import.meta.url).href;
      const script = `import { replaceWindowsExecutable } from ${JSON.stringify(moduleUrl)};
        try {
          replaceWindowsExecutable(${JSON.stringify(`${staged}.missing`)}, Deno.execPath());
          throw new Error("Expected the missing replacement to fail");
        } catch (error) {
          if (!(error instanceof Deno.errors.NotFound)) throw error;
          Deno.statSync(Deno.execPath());
        }
        replaceWindowsExecutable(${JSON.stringify(staged)}, Deno.execPath());`;
      const result = await new Deno.Command(binary, {
        args: ["eval", script],
        stdout: "piped",
        stderr: "piped",
        signal: AbortSignal.timeout(45_000),
      }).output();
      assertEquals(result.code, 0, new TextDecoder().decode(result.stderr));
      assertEquals(await Deno.readTextFile(binary), "verified replacement");
      assertEquals(hash(await Deno.readFile(`${binary}.update-backup`)), previous);
    });
  },
});
