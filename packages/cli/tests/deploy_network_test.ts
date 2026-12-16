import { decodeBase64Url } from "@std/encoding/base64url";
import {
  createUploadAuthorization,
  executeNetworkDeploy,
  type NetworkDeployProgress,
  networkDeploySucceeded,
  publishEventWithSimplePool,
  type RelayPublishResult,
} from "../src/deploy-network.ts";
import { createPrivateKeySigner } from "../src/signing.ts";
import {
  type DeployManifestTemplate,
  type ManifestFileMapping,
  NAPPLET_KIND_ROOT,
  NAPPLET_KIND_SNAPSHOT,
  type SignedNostrEvent,
} from "../src/types.ts";
import { assert, assertEquals, withTempDir } from "./assert.ts";

const privateKeyHex = "01".padStart(64, "0");
const signer = createPrivateKeySigner(privateKeyHex);
const sha256 = "1bc04b5291c26a46d918139138b992d2de976d6851d0893b0476b85bfbdfc6e6";
const secondSha256 = "a172cedcae47474b615c54d510a5d84a8dea3032e958587430b413538be3f333";

interface FetchCall {
  url: string;
  method: string;
  authorization?: string;
  xSha256?: string;
  contentType?: string;
}

function decodeAuthEvent(header: string): SignedNostrEvent {
  const encoded = header.slice("Nostr ".length);
  const json = new TextDecoder().decode(decodeBase64Url(encoded));
  return JSON.parse(json) as SignedNostrEvent;
}

function decodeStandardAuthEvent(header: string): SignedNostrEvent {
  const encoded = header.slice("Nostr ".length);
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as SignedNostrEvent;
}

interface FakeFetchOptions {
  headStatus?: (url: string) => number;
  putResponse?: (url: string) => Response;
}

function createFakeFetch(
  calls: FetchCall[],
  options: FakeFetchOptions = {},
): typeof fetch {
  const headStatus = options.headStatus ?? (() => 404);
  const putResponse = options.putResponse ??
    (() =>
      new Response(JSON.stringify({ url: "https://blob.example", sha256, size: 5 }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }));
  return ((input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      method: init?.method ?? "GET",
      authorization: headers.get("authorization") ?? undefined,
      xSha256: headers.get("x-sha-256") ?? undefined,
      contentType: headers.get("content-type") ?? undefined,
    });
    if (init?.method === "HEAD") {
      return Promise.resolve(new Response(null, { status: headStatus(url) }));
    }
    return Promise.resolve(putResponse(url));
  }) as typeof fetch;
}

function fakePublish(): {
  publish: (relays: string[], event: SignedNostrEvent) => Promise<RelayPublishResult[]>;
  events: SignedNostrEvent[];
} {
  const events: SignedNostrEvent[] = [];
  return {
    events,
    publish: (relays, event) => {
      events.push(event);
      return Promise.resolve(relays.map((relay) => ({ relay, eventId: event.id, success: true })));
    },
  };
}

Deno.test("createUploadAuthorization signs a base64url upload token scoped to the server", async () => {
  const header = await createUploadAuthorization(signer, [sha256], () => 123, "blob.example");
  assert(header.startsWith("Nostr "));
  const encoded = header.slice("Nostr ".length);
  // BUD-11 requires base64url without padding.
  assert(!/[+/=]/.test(encoded), "auth token must be base64url without padding");
  const event = decodeAuthEvent(header);
  assertEquals(event.kind, 24242);
  assertEquals(event.created_at, 123);
  assertEquals(event.pubkey, signer.pubkey);
  assertEquals(event.tags, [
    ["t", "upload"],
    ["x", sha256],
    ["expiration", "3723"],
    ["client", "napplet"],
    ["server", "blob.example"],
  ]);
});

Deno.test("createUploadAuthorization omits the server tag when unscoped", async () => {
  const event = decodeAuthEvent(await createUploadAuthorization(signer, [sha256], () => 123));
  assertEquals(event.tags.some((tag) => tag[0] === "server"), false);
});

Deno.test("createUploadAuthorization can encode legacy standard base64 auth", async () => {
  const header = await createUploadAuthorization(signer, [sha256], () => 123, undefined, "base64");
  assert(header.startsWith("Nostr "));
  const encoded = header.slice("Nostr ".length);
  assert(/[=+/]/.test(encoded), "legacy auth token should use standard base64");
  const event = decodeStandardAuthEvent(header);
  assertEquals(event.kind, 24242);
  assertEquals(event.tags.some((tag) => tag[0] === "server"), false);
});

Deno.test("executeNetworkDeploy uploads unique files and publishes signed manifests", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish, events } = fakePublish();
    const progress: NetworkDeployProgress[] = [];

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls),
        publish,
        now: () => 123,
        onProgress: (event) => progress.push(event),
      },
    );

    assertEquals(result.uploaded.length, 1);
    assertEquals(result.uploaded[0].success, true);
    assertEquals(result.published.length, 2);
    assertEquals(result.uploadSummary, {
      servers: 1,
      serversFullyUploaded: 1,
      totalUploads: 1,
      failedUploads: 0,
    });
    assertEquals(events.map((event) => event.kind), [NAPPLET_KIND_ROOT, NAPPLET_KIND_SNAPSHOT]);
    assertEquals(calls.map((call) => call.method), ["HEAD", "PUT"]);
    // BUD-02: upload carries the content hash and MIME type from @std/media-types.
    assertEquals(calls[1].xSha256, sha256);
    assertEquals(calls[1].contentType, "text/html; charset=UTF-8");
    assert(calls[1].authorization?.startsWith("Nostr "));
    assertEquals(networkDeploySucceeded(result, manifests), true);
    assertEquals(progress.map((event) => event.type), [
      "upload:start",
      "upload:result",
      "upload:complete",
      "publish:start",
      "publish:event",
      "publish:event",
      "publish:complete",
    ]);
    assertEquals(progress[0], {
      type: "upload:start",
      files: 1,
      servers: 1,
      totalUploads: 1,
    });
  });
});

Deno.test("executeNetworkDeploy fails when the server stores a mismatched blob", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish, events } = fakePublish();

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () =>
            new Response(JSON.stringify({ sha256: "0".repeat(64) }), {
              status: 201,
              headers: { "content-type": "application/json" },
            }),
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploaded[0].success, false);
    assert(result.uploaded[0].error?.includes("does not match expected"));
    assertEquals(result.published.length, 0);
    assertEquals(events.length, 0);
  });
});

Deno.test("executeNetworkDeploy still uploads when HEAD preflight errors", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      { fetch: createFakeFetch(calls, { headStatus: () => 500 }), publish, now: () => 123 },
    );

    assertEquals(calls.map((call) => call.method), ["HEAD", "PUT"]);
    assertEquals(result.uploaded[0].success, true);
    assertEquals(result.uploaded[0].skipped, false);
  });
});

Deno.test("executeNetworkDeploy scopes each server's token to its own host", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();

    await executeNetworkDeploy(
      manifests,
      {
        relays: ["wss://relay.example"],
        blossomServers: ["https://a.example", "https://b.example"],
      },
      signer,
      { fetch: createFakeFetch(calls), publish, now: () => 123 },
    );

    const puts = calls.filter((call) => call.method === "PUT");
    const hosts = puts.map((call) => {
      const event = decodeAuthEvent(call.authorization ?? "");
      return event.tags.find((tag) => tag[0] === "server")?.[1];
    });
    assertEquals(hosts, ["a.example", "b.example"]);
  });
});

Deno.test("executeNetworkDeploy retries without server scope on server URL mismatch", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();
    let attempts = 0;

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () => {
            attempts += 1;
            if (attempts === 1) {
              return new Response(JSON.stringify({ message: "Server URL mismatch" }), {
                status: 401,
                headers: { "content-type": "application/json" },
              });
            }
            return new Response(JSON.stringify({ sha256 }), {
              status: 201,
              headers: { "content-type": "application/json" },
            });
          },
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploaded[0].success, true);
    const puts = calls.filter((call) => call.method === "PUT");
    assertEquals(puts.length, 2);
    assertEquals(
      decodeAuthEvent(puts[0].authorization ?? "").tags.find((tag) => tag[0] === "server")?.[1],
      "blob.example",
    );
    assertEquals(
      decodeAuthEvent(puts[1].authorization ?? "").tags.some((tag) => tag[0] === "server"),
      false,
    );
  });
});

Deno.test("executeNetworkDeploy retries without server scope when a gateway masks the auth failure", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();
    let attempts = 0;

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () => {
            attempts += 1;
            if (attempts === 1) {
              return new Response("<html>Bad Gateway</html>", {
                status: 502,
                headers: { "content-type": "text/html" },
              });
            }
            return new Response(JSON.stringify({ sha256 }), {
              status: 201,
              headers: { "content-type": "application/json" },
            });
          },
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploaded[0].success, true);
    const puts = calls.filter((call) => call.method === "PUT");
    assertEquals(puts.length, 2);
    assertEquals(
      decodeAuthEvent(puts[0].authorization ?? "").tags.find((tag) => tag[0] === "server")?.[1],
      "blob.example",
    );
    assertEquals(
      decodeAuthEvent(puts[1].authorization ?? "").tags.some((tag) => tag[0] === "server"),
      false,
    );
  });
});

for (const status of [502, 503, 504]) {
  Deno.test(`executeNetworkDeploy tries every auth attempt on a persistent gateway ${status}`, async () => {
    await withTempDir(async (dir) => {
      await Deno.writeTextFile(`${dir}/index.html`, "index");
      const manifests = await manifestsFor(dir);
      const calls: FetchCall[] = [];
      const { publish, events } = fakePublish();

      const result = await executeNetworkDeploy(
        manifests,
        { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
        signer,
        {
          fetch: createFakeFetch(calls, {
            putResponse: () => new Response("bad gateway", { status }),
          }),
          publish,
          now: () => 123,
        },
      );

      const puts = calls.filter((call) => call.method === "PUT");
      assertEquals(puts.length, 3);
      assertEquals(result.uploaded[0].success, false);
      assert(result.uploaded[0].error?.includes(`HTTP ${status}`), result.uploaded[0].error);
      assertEquals(result.published.length, 0);
      assertEquals(events.length, 0);
      assertEquals(
        decodeAuthEvent(puts[0].authorization ?? "").tags.find((tag) => tag[0] === "server")?.[1],
        "blob.example",
      );
      assertEquals(
        decodeAuthEvent(puts[1].authorization ?? "").tags.some((tag) => tag[0] === "server"),
        false,
      );
      assertEquals(
        decodeStandardAuthEvent(puts[2].authorization ?? "").tags.some((tag) =>
          tag[0] === "server"
        ),
        false,
      );
    });
  });
}

Deno.test("executeNetworkDeploy does not retry other 5xx responses, whatever their body says", async () => {
  const responses: { status: number; body: string }[] = [
    { status: 500, body: "nope" },
    { status: 500, body: "upstream returned HTTP 502" },
    { status: 500, body: "upstream returned HTTP 401: invalid authorization" },
    { status: 501, body: "nope" },
    { status: 505, body: "nope" },
  ];
  for (const { status, body } of responses) {
    await withTempDir(async (dir) => {
      await Deno.writeTextFile(`${dir}/index.html`, "index");
      const manifests = await manifestsFor(dir);
      const calls: FetchCall[] = [];
      const { publish } = fakePublish();

      const result = await executeNetworkDeploy(
        manifests,
        { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
        signer,
        {
          fetch: createFakeFetch(calls, {
            putResponse: () => new Response(body, { status }),
          }),
          publish,
          now: () => 123,
        },
      );

      assertEquals(calls.filter((call) => call.method === "PUT").length, 1);
      assertEquals(result.uploaded[0].success, false);
      assert(result.uploaded[0].error?.includes(`HTTP ${status}`), result.uploaded[0].error);
    });
  }
});

Deno.test("executeNetworkDeploy sends later files straight to the token that got past the gateway", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    await Deno.writeTextFile(`${dir}/app.js`, "app");
    const manifests = await manifestsFor(dir, [
      { path: "/index.html", sha256 },
      { path: "/app.js", sha256: secondSha256 },
    ]);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();
    const serverTag = (call: FetchCall) =>
      decodeAuthEvent(call.authorization ?? "").tags.find((tag) => tag[0] === "server")?.[1];

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () => {
            // The fake records the call before asking for a response, so the last call is this PUT.
            const call = calls[calls.length - 1];
            if (serverTag(call)) return new Response("<html>Bad Gateway</html>", { status: 502 });
            return new Response(JSON.stringify({ sha256: call.xSha256 }), {
              status: 201,
              headers: { "content-type": "application/json" },
            });
          },
        }),
        publish,
        now: () => 123,
      },
    );

    const puts = calls.filter((call) => call.method === "PUT");
    assertEquals(puts.map((call) => call.xSha256), [sha256, sha256, secondSha256]);
    assertEquals(puts.map(serverTag), ["blob.example", undefined, undefined]);
    assertEquals(result.uploaded.map((upload) => upload.success), [true, true]);
    assertEquals(networkDeploySucceeded(result, manifests), true);
  });
});

Deno.test("executeNetworkDeploy retries with legacy base64 auth when base64url is rejected", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish } = fakePublish();
    let attempts = 0;

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () => {
            attempts += 1;
            if (attempts === 1) {
              return new Response(null, {
                status: 401,
                headers: { "x-reason": "Server not in authorization token scope" },
              });
            }
            if (attempts === 2) {
              return new Response(null, {
                status: 400,
                headers: { "x-reason": "Invalid auth string" },
              });
            }
            return new Response(JSON.stringify({ sha256 }), {
              status: 201,
              headers: { "content-type": "application/json" },
            });
          },
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploaded[0].success, true);
    const puts = calls.filter((call) => call.method === "PUT");
    assertEquals(puts.length, 3);
    assertEquals(
      decodeAuthEvent(puts[1].authorization ?? "").tags.some((tag) => tag[0] === "server"),
      false,
    );
    assertEquals(
      decodeStandardAuthEvent(puts[2].authorization ?? "").tags.some((tag) => tag[0] === "server"),
      false,
    );
  });
});

Deno.test("executeNetworkDeploy publishes when one mirror fails but another is complete", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish, events } = fakePublish();

    const result = await executeNetworkDeploy(
      manifests,
      {
        relays: ["wss://relay.example"],
        blossomServers: [
          "https://a.example",
          "https://b.example",
          "https://c.example",
        ],
      },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: (url) =>
            url.startsWith("https://b.example")
              ? new Response("nope", { status: 500 })
              : new Response(JSON.stringify({ sha256 }), {
                status: 201,
                headers: { "content-type": "application/json" },
              }),
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploadSummary, {
      servers: 3,
      serversFullyUploaded: 2,
      totalUploads: 3,
      failedUploads: 1,
    });
    assertEquals(result.published.length, 2);
    assertEquals(events.length, 2);
    assertEquals(networkDeploySucceeded(result, manifests), true);
  });
});

Deno.test("executeNetworkDeploy skips publish when uploads are split across incomplete mirrors", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    await Deno.writeTextFile(`${dir}/app.js`, "app");
    const manifests = await manifestsFor(dir, [
      { path: "/index.html", sha256 },
      { path: "/app.js", sha256: secondSha256 },
    ]);
    const calls: FetchCall[] = [];
    const { publish, events } = fakePublish();
    let uploads = 0;

    const result = await executeNetworkDeploy(
      manifests,
      {
        relays: ["wss://relay.example"],
        blossomServers: ["https://a.example", "https://b.example"],
      },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: () => {
            const upload = uploads;
            uploads += 1;
            if (upload === 1 || upload === 2) return new Response("nope", { status: 500 });
            const storedSha256 = upload === 0 ? sha256 : secondSha256;
            return new Response(JSON.stringify({ sha256: storedSha256 }), {
              status: 201,
              headers: { "content-type": "application/json" },
            });
          },
        }),
        publish,
        now: () => 123,
      },
    );

    assertEquals(result.uploadSummary, {
      servers: 2,
      serversFullyUploaded: 0,
      totalUploads: 4,
      failedUploads: 2,
    });
    assertEquals(result.published.length, 0);
    assertEquals(events.length, 0);
    assertEquals(networkDeploySucceeded(result, manifests), false);
  });
});

// Current NIP-5D events: x holds the /index.html hash; extra files stand in for referenced blobs.
async function manifestsFor(
  dir: string,
  files: ManifestFileMapping[] = [{ path: "/index.html", sha256 }],
): Promise<DeployManifestTemplate[]> {
  const artifactHash = files.find((file) => file.path === "/index.html")!.sha256;
  const root = await signer.sign({
    kind: NAPPLET_KIND_ROOT,
    created_at: 123,
    tags: [["x", artifactHash]],
    content: "Feed",
  });
  const snapshot = await signer.sign({
    kind: NAPPLET_KIND_SNAPSHOT,
    created_at: 123,
    tags: [["a", `${NAPPLET_KIND_ROOT}:${signer.pubkey}:`], ["x", artifactHash]],
    content: "Feed",
  });
  return [
    manifest(dir, NAPPLET_KIND_ROOT, root, files, artifactHash),
    manifest(dir, NAPPLET_KIND_SNAPSHOT, snapshot, files, artifactHash),
  ];
}

function manifest(
  dir: string,
  kind: typeof NAPPLET_KIND_ROOT | typeof NAPPLET_KIND_SNAPSHOT,
  signedEvent: SignedNostrEvent,
  files: ManifestFileMapping[],
  artifactHash: string,
): DeployManifestTemplate {
  return {
    item: {
      candidate: { name: "feed", dir, indexHtml: `${dir}/index.html` },
      target: kind === NAPPLET_KIND_ROOT ? "root" : "snapshot",
      kind,
    },
    files: files.map((file) => ({ ...file })),
    format: "current",
    artifactHash,
    template: signedEvent,
    signedEvent,
  };
}

Deno.test("publishEventWithSimplePool reports a relay it cannot reach as a failed publish", async () => {
  // nostr-tools resolves with a "connection failure" reason instead of rejecting; this test has no network access.
  const signer = createPrivateKeySigner(privateKeyHex);
  const event = await signer.sign({ kind: 1, created_at: 1, tags: [], content: "unreachable" });
  const [result] = await publishEventWithSimplePool(["ws://127.0.0.1:1"], event);
  assertEquals(result.success, false);
  assert(result.error?.startsWith("connection failure"), result.error);
});

Deno.test("executeNetworkDeploy mirrors blobs to signer servers via BUD-04 and publishes to the outbox", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const mirrorBodies: unknown[] = [];
    const baseFetch = createFakeFetch(calls);
    const fetcher = ((input, init) => {
      if (String(input).endsWith("/mirror")) mirrorBodies.push(JSON.parse(String(init?.body)));
      return baseFetch(input, init);
    }) as typeof fetch;
    const published: { relays: string[]; eventId: string }[] = [];
    const progress: NetworkDeployProgress[] = [];

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: fetcher,
        publish: (relays, event) => {
          published.push({ relays, eventId: event.id });
          return Promise.resolve(relays.map((relay) => ({ relay, eventId: event.id, success: true })));
        },
        now: () => 123,
        onProgress: (event) => progress.push(event),
        userLists: { outboxRelays: ["wss://outbox.example"], mirrorServers: ["https://mine.example"], warnings: ["note"] },
      },
    );

    assertEquals(calls.filter((call) => call.url.startsWith("https://mine.example")).map((call) => `${call.method} ${call.url}`), [
      `HEAD https://mine.example/${sha256}`,
      "PUT https://mine.example/mirror",
    ]);
    assertEquals(mirrorBodies, [{ url: `https://blob.example/${sha256}` }]);
    assertEquals(result.mirrored?.map((item) => [item.server, item.success, item.mode]), [["https://mine.example", true, "mirror"]]);
    assertEquals(published.filter((item) => item.relays[0] === "wss://outbox.example").length, 2);
    assertEquals(result.outboxPublished?.length, 2);
    assertEquals(result.userListWarnings, ["note"]);
    assertEquals(progress.slice(-5).map((event) => event.type), [
      "mirror:start",
      "mirror:result",
      "mirror:complete",
      "outbox:start",
      "outbox:complete",
    ]);
  });
});

Deno.test("executeNetworkDeploy falls back to upload when a signer server rejects /mirror", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const descriptor = () =>
      new Response(JSON.stringify({ sha256 }), { status: 201, headers: { "content-type": "application/json" } });
    const { publish } = fakePublish();

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: (url) => url.endsWith("/mirror") ? new Response("no", { status: 404 }) : descriptor(),
        }),
        publish,
        now: () => 123,
        userLists: { outboxRelays: [], mirrorServers: ["https://mine.example"] },
      },
    );

    assertEquals(calls.filter((call) => call.url.startsWith("https://mine.example")).map((call) => `${call.method} ${call.url}`), [
      `HEAD https://mine.example/${sha256}`,
      "PUT https://mine.example/mirror",
      `HEAD https://mine.example/${sha256}`,
      "PUT https://mine.example/upload",
    ]);
    assertEquals(result.mirrored?.map((item) => [item.success, item.mode]), [[true, "upload"]]);
    assertEquals(result.outboxPublished, []);
  });
});

Deno.test("executeNetworkDeploy keeps success when signer mirrors and outbox relays fail", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const descriptor = () =>
      new Response(JSON.stringify({ sha256 }), { status: 201, headers: { "content-type": "application/json" } });

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, {
          putResponse: (url) => url.startsWith("https://mine.example") ? new Response("down", { status: 500 }) : descriptor(),
        }),
        publish: (relays, event) =>
          relays[0] === "wss://outbox.example"
            ? Promise.reject(new Error("offline"))
            : Promise.resolve(relays.map((relay) => ({ relay, eventId: event.id, success: true }))),
        now: () => 123,
        userLists: { outboxRelays: ["wss://outbox.example"], mirrorServers: ["https://mine.example"] },
      },
    );

    assertEquals(result.mirrored?.[0].success, false);
    assert(result.mirrored?.[0].error?.includes("mirror attempt"));
    assertEquals(result.outboxPublished?.every((item) => !item.success && item.error === "offline"), true);
    assertEquals(networkDeploySucceeded(result, manifests), true);
  });
});

Deno.test("executeNetworkDeploy does not mirror or use the outbox when no configured server is complete", async () => {
  await withTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/index.html`, "index");
    const manifests = await manifestsFor(dir);
    const calls: FetchCall[] = [];
    const { publish, events } = fakePublish();

    const result = await executeNetworkDeploy(
      manifests,
      { relays: ["wss://relay.example"], blossomServers: ["https://blob.example"] },
      signer,
      {
        fetch: createFakeFetch(calls, { putResponse: () => new Response("down", { status: 500 }) }),
        publish,
        now: () => 123,
        userLists: { outboxRelays: ["wss://outbox.example"], mirrorServers: ["https://mine.example"] },
      },
    );

    assertEquals(calls.some((call) => call.url.startsWith("https://mine.example")), false);
    assertEquals(events.length, 0);
    assertEquals(result.mirrored, undefined);
  });
});
