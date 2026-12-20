import { join, resolve } from "node:path";
import { runCommand } from "../src/process.ts";
import { assert, assertEquals, withTempDir } from "./assert.ts";

// Opt in with an absolute or relative path to a trusted Rust guest (see README).
const project = Deno.env.get("NAPPLET_TEST_WASM_PROJECT");

Deno.test({
  name: "standalone wasm build compiles a Rust guest and check rejects tampered output",
  ignore: !project,
  async fn() {
    const binary = Deno.env.get("NAPPLET_TEST_BINARY");
    assert(project && binary, "Set NAPPLET_TEST_WASM_PROJECT and NAPPLET_TEST_BINARY");
    const config = JSON.parse(await Deno.readTextFile(join(project, "napplet.json")));
    assert(
      !config.module && config.requires.length && config.optional.length,
      "Use a Cargo project with both required and optional contracts",
    );
    await withTempDir(async (dir) => {
      const out = join(dir, "guest dist");
      const wasm = (...args: string[]) =>
        runCommand(resolve(binary), ["wasm", ...args, "--json"], { cwd: dir, env: { CI: "true" } });
      const build = await wasm("build", resolve(project), "--out-dir", out);
      assertEquals(build.code, 0, build.stderr);
      const files = await Array.fromAsync(Deno.readDir(out), (file) => file.name);
      assertEquals(files.sort(), ["app.wasm", "manifest.json"]);

      const modulePath = join(out, "app.wasm");
      const manifestPath = join(out, "manifest.json");
      const bytes = await Deno.readFile(modulePath);
      assert(WebAssembly.validate(bytes));
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex();
      const manifest = JSON.parse(await Deno.readTextFile(manifestPath));
      const tags = (name: string) =>
        (manifest.tags as string[][])
          .filter(([key]) => key === name).map(([, value]) => value);
      assertEquals(manifest.kind, 1063);
      assertEquals(tags("projection"), ["napplet-wasm/1"]);
      assertEquals(tags("m"), ["application/wasm"]);
      assertEquals(tags("x"), [hash]);
      assertEquals(tags("size"), [String(bytes.length)]);
      assertEquals(tags("surface"), [config.surface]);
      assertEquals(tags("R"), config.requires);
      assertEquals(tags("O"), config.optional);

      const check = await wasm("check", out);
      assertEquals(check.code, 0, check.stderr);
      const report = JSON.parse(check.stdout);
      assertEquals(report, JSON.parse(build.stdout));
      assertEquals(report.manifest, manifest);
      assertEquals(report.hash, hash);
      assertEquals(report.signature, "unsigned");

      // Repackage a prebuilt module without a Cargo.toml, using both path defaults.
      const prebuilt = { ...config, module: "guest dist/app.wasm" };
      delete prebuilt.crate;
      await Deno.writeTextFile(join(dir, "napplet.json"), JSON.stringify(prebuilt));
      const packaged = await wasm("build");
      assertEquals(packaged.code, 0, packaged.stderr);
      const inspected = await wasm("check");
      assertEquals(inspected.code, 0, inspected.stderr);
      assertEquals(JSON.parse(inspected.stdout).hash, hash);
      assertEquals(JSON.parse(inspected.stdout).manifest.tags, manifest.tags);

      const expectRejection = async () => {
        const failed = await wasm("check", out);
        assert(failed.code !== 0);
        assertEquals(failed.stdout, "");
        assert(JSON.parse(failed.stderr).error);
      };
      const altered = bytes.slice();
      altered[altered.length - 1] ^= 1;
      await Deno.writeFile(modulePath, altered);
      await expectRejection();
      await Deno.writeFile(modulePath, bytes);
      manifest.tags.push(["O", config.requires[0]]);
      await Deno.writeTextFile(manifestPath, JSON.stringify(manifest));
      await expectRejection();
    });
  },
});
