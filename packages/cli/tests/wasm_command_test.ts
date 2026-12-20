import { gzipSync } from "fflate";
import { join } from "node:path";
import { main } from "../src/cli.ts";
import { commandHelp, WASM_HELP } from "../src/help.ts";
import { commandWasm } from "../src/wasm-command.ts";
import { assert, assertEquals, withTempDir } from "./assert.ts";

async function withCache(test: (dir: string) => Promise<void>) {
  const env = ["NAPPLET_CACHE_DIR", "NAPPLET_WASM_CLI"].map((key) =>
    [key, Deno.env.get(key)] as const
  );
  await withTempDir(async (dir) => {
    try {
      Deno.env.set("NAPPLET_CACHE_DIR", dir);
      Deno.env.delete("NAPPLET_WASM_CLI");
      await test(dir);
    } finally {
      for (const [key, value] of env) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  });
}

const node = () =>
  Promise.resolve({ executable: "/private/node", npmCli: "", env: { PATH: "tools" } });

Deno.test("wasm build forwards literal arguments, diagnostics and the child exit status", () =>
  withCache(async (dir) => {
    const cli = join(dir, "trusted toolkit.mjs");
    await Deno.writeTextFile(cli, "");
    Deno.env.set("NAPPLET_WASM_CLI", cli);
    const argv = ["build", "project with spaces", "--out-dir", "out;dir", "--json"];
    const out: string[] = [];
    const err: string[] = [];
    const code = await commandWasm(argv, {
      node,
      runner(command, args, options) {
        assertEquals(command, "/private/node");
        assertEquals(args, [cli, ...argv]);
        assertEquals(options?.env?.PATH, "tools");
        assertEquals(options?.env?.NAPPLET_CI_SIGNING_KEY, "");
        assertEquals(options?.env?.NAPPLET_KEYSTORE_PASSWORD, "");
        return Promise.resolve({ code: 7, stdout: "", stderr: '{"error":"bad module"}\n' });
      },
      writeStdout: (value) => out.push(value),
      writeStderr: (value) => err.push(value),
    });
    assertEquals(code, 7);
    assertEquals(out, []);
    assertEquals(err, ['{"error":"bad module"}']);
  }));

Deno.test("wasm help and unknown commands never provision the private tools", async () => {
  const output: string[] = [];
  const write = (value: string) => output.push(value);
  const streams = { writeStdout: write, writeStderr: write };
  assertEquals(commandHelp("wasm"), WASM_HELP);
  assert(WASM_HELP.includes("WASM projection without a browser"));
  assertEquals(await commandWasm([], streams), 0);
  assertEquals(await commandWasm(["--help"], streams), 0);
  assertEquals(await commandWasm(["publish", "--json"], streams), 2);
  assertEquals(output, [WASM_HELP, WASM_HELP, '{"error":"Unknown WASM command: publish"}']);
});

Deno.test("main routes wasm check without migrating an unrelated web project", () =>
  withTempDir(async (dir) => {
    const cwd = Deno.cwd();
    try {
      Deno.chdir(dir);
      await Deno.mkdir(".napplet");
      await Deno.writeTextFile(".napplet/config.json", "{}");
      const calls: string[][] = [];
      const code = await main(["-i", "wasm", "check", "dist", "--json"], {
        runWasm(args) {
          calls.push([...args]);
          return 11;
        },
      });
      assertEquals(code, 11);
      assertEquals(calls, [["check", "dist", "--json"]]);
      assertEquals(await Deno.readTextFile(".napplet/config.json"), "{}");
    } finally {
      Deno.chdir(cwd);
    }
  }));

Deno.test("an explicit local toolkit path must be absolute", () =>
  withCache(async () => {
    Deno.env.set("NAPPLET_WASM_CLI", "relative-tool.mjs");
    const errors: string[] = [];
    const code = await commandWasm(["check", "--json"], { writeStderr: (msg) => errors.push(msg) });
    assertEquals(code, 1);
    assert(JSON.parse(errors[0]).error.includes("absolute path"));
  }));

Deno.test("toolkit verifies downloads and offline cache hits, then removes extracted files", () =>
  withCache(async (dir) => {
    const revision = "a".repeat(40);
    const tar = new Uint8Array(2048);
    const encoder = new TextEncoder();
    tar.set(encoder.encode(`wasm-${revision}/bin/napplet-wasm.mjs`));
    tar.set(encoder.encode("0000644\0"), 100);
    tar.set(encoder.encode("00000000003\0"), 124);
    tar[156] = 48;
    tar.set(encoder.encode("abc"), 512);
    const archive = gzipSync(tar);
    const sha256 = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(archive)))
      .toHex();
    const path = join(dir, "wasm", `${revision}.tar.gz`);
    let downloads = 0;
    let payload = archive.slice(1);
    let extracted = "";
    let runs = 0;
    const out: string[] = [];
    const err: string[] = [];
    const check = () =>
      commandWasm(["check", "--json"], {
        node,
        pin: { revision, sha256 },
        fetcher(url) {
          assertEquals(String(url), `https://codeload.github.com/napplet/wasm/tar.gz/${revision}`);
          ++downloads;
          return Promise.resolve(new Response(new Uint8Array(payload)));
        },
        async runner(_, [script, ...args]) {
          ++runs;
          extracted = script;
          assertEquals(await Deno.readTextFile(script), "abc");
          assertEquals(args, ["check", "--json"]);
          return { code: 0, stdout: '{"signature":"unsigned"}\n', stderr: "" };
        },
        writeStdout: (value) => out.push(value),
        writeStderr: (value) => err.push(value),
      });
    assertEquals(await check(), 1);
    assert(JSON.parse(err.pop()!).error.includes("checksum mismatch"));
    assert(!(await Deno.stat(path).catch(() => undefined)));
    assertEquals(runs, 0);
    payload = archive.slice();
    assertEquals(await check(), 0);
    assertEquals(out, ['{"signature":"unsigned"}']);
    assertEquals(err, []);
    assert(!(await Deno.stat(extracted).catch(() => undefined)));
    assertEquals(await check(), 0);
    assertEquals(downloads, 2);
    await Deno.writeFile(path, archive.slice(1));
    assertEquals(await check(), 1);
    assert(JSON.parse(err[0]).error.includes("checksum mismatch"));
    assertEquals(runs, 2);
    assertEquals(downloads, 2);
  }));
