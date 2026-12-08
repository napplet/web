import type { AbstractSimplePool } from "nostr-tools/abstract-pool";
import { Relay } from "applesauce-relay";
import { NostrConnectSigner } from "applesauce-signers";
import { decrypt, encrypt, getConversationKey } from "nostr-tools/nip44";
import { finalizeEvent, generateSecretKey, getPublicKey } from "nostr-tools/pure";
import { bytesToHex } from "nostr-tools/utils";
import {
  closeNostrConnectPool,
  ensureNostrConnectPool,
  proxiedInformationDocument,
} from "../src/nostr-connect-pool.ts";
import {
  buildPerms,
  connectRemoteSigner,
  detectBunkerLine,
  renderQrMatrix,
} from "../src/nostr-connect.ts";
import { decodeNbunksec } from "../src/signing.ts";
import { assert, assertEquals } from "./assert.ts";

const NOSTR_CONNECT_KIND = 24133;

interface RpcEvent {
  kind: number;
  pubkey: string;
  content: string;
  tags: string[][];
  created_at: number;
  id: string;
  sig: string;
}

type EventHandler = (event: RpcEvent) => void;

/**
 * In-memory pool that plays the role of a remote NIP-46 signer. It never
 * touches a real relay: on publish it decrypts the client's request with the
 * shared NIP-44 conversation key and delivers an encrypted response to every
 * recorded subscription listener.
 */
class FakeRemotePool {
  private readonly listeners: EventHandler[] = [];
  /** The nostrconnect:// secret a conformant signer echoes back as its connect result. */
  connectSecret?: string;

  constructor(
    private readonly remoteSk: Uint8Array,
    private readonly remotePubkey: string,
    private readonly userPubkey = remotePubkey,
    private readonly options: { autoAck?: boolean; connectResult?: string } = {},
  ) {}

  subscribe(
    _relays: string[],
    filter: unknown,
    handlers: { onevent?: EventHandler },
  ): { close(): void } {
    if (handlers?.onevent) this.listeners.push(handlers.onevent);
    if (handlers?.onevent && this.options.autoAck) {
      const clientPubkey = extractClientPubkey(filter);
      if (clientPubkey) {
        queueMicrotask(() => {
          handlers.onevent?.(this.responseEvent(clientPubkey, {
            result: this.options.connectResult ?? this.connectSecret ?? "ack",
          }));
        });
      }
    }
    return { close: () => {} };
  }

  publish(_relays: string[], event: RpcEvent): Promise<void>[] {
    const convKey = getConversationKey(this.remoteSk, event.pubkey);
    const request = JSON.parse(decrypt(event.content, convKey)) as {
      id: string;
      method: string;
    };
    const result = request.method === "get_public_key"
      ? this.userPubkey
      : this.options.connectResult ?? "ack";
    const response = this.responseEvent(event.pubkey, { id: request.id, result });
    queueMicrotask(() => {
      for (const listener of this.listeners) listener(response);
    });
    return [Promise.resolve()];
  }

  close(_relays: string[]): void {}

  private responseEvent(clientPubkey: string, response: { id?: string; result: string }): RpcEvent {
    const convKey = getConversationKey(this.remoteSk, clientPubkey);
    return finalizeEvent({
      kind: NOSTR_CONNECT_KIND,
      content: encrypt(JSON.stringify(response), convKey),
      tags: [["p", clientPubkey]],
      created_at: Math.floor(Date.now() / 1000),
    }, this.remoteSk);
  }
}

function extractClientPubkey(filter: unknown): string | null {
  if (!filter || typeof filter !== "object") return null;
  const value = (filter as { "#p"?: unknown })["#p"];
  if (!Array.isArray(value) || typeof value[0] !== "string") return null;
  return value[0];
}

Deno.test("buildPerms lists get_public_key then per-kind sign_event", () => {
  assertEquals(buildPerms([]), ["get_public_key"]);
  assertEquals(buildPerms([1, 24242]), [
    "get_public_key",
    "sign_event:1",
    "sign_event:24242",
  ]);
});

Deno.test("detectBunkerLine accepts bunker:// and rejects noise", () => {
  assertEquals(detectBunkerLine("bunker://abc"), "bunker://abc");
  assertEquals(detectBunkerLine("  bunker://abc  "), "bunker://abc");
  assertEquals(detectBunkerLine("nostrconnect://abc"), null);
  assertEquals(detectBunkerLine("just some text"), null);
  assertEquals(detectBunkerLine(""), null);
});

Deno.test("renderQrMatrix renders half-block rows with a quiet zone", () => {
  const matrix = [
    [true, false],
    [false, true],
  ];
  const lines = renderQrMatrix(matrix, 2);
  // 1 top border + 1 content row (two matrix rows folded) + 1 bottom border.
  assertEquals(lines.length, 3);
  // Each row is width (2) + a quiet-zone border of 2 modules on each side.
  for (const line of lines) assertEquals(line.length, 6);
  assert(lines[1].includes("▀") || lines[1].includes("▄") || lines[1].includes("█"));
  assertEquals(renderQrMatrix([], 2), []);
});

Deno.test("ensureNostrConnectPool wires applesauce signer static pool fallback", () => {
  const pool = ensureNostrConnectPool();
  assertEquals(NostrConnectSigner.pool, pool);
  // No liveness sources, so cold relays are used for the first NIP-46 publish/subscription.
  assertEquals(pool.liveness.length, 0);
  assertEquals(pool.filterRelays(["wss://relay.example"]), ["wss://relay.example"]);
  closeNostrConnectPool();
  assertEquals(NostrConnectSigner.pool, undefined);
});

Deno.test("ensureNostrConnectPool keeps the direct NIP-11 fetch without a proxy and restores it on close", () => {
  const original = Relay.fetchInformationDocument;
  ensureNostrConnectPool();
  assertEquals(Relay.fetchInformationDocument, original);
  closeNostrConnectPool();
  assertEquals(Relay.fetchInformationDocument, original);
});

Deno.test({
  name: "proxiedInformationDocument returns a promise that resolves to null when the fetch fails",
  // The denied fetch settles before the 10 s AbortSignal.timeout fires, leaving that timer pending.
  sanitizeOps: false,
  async fn() {
    const pending = proxiedInformationDocument("ws://127.0.0.1:9");
    assert(pending instanceof Promise);
    assertEquals(await pending, null);
  },
});

Deno.test("connectRemoteSigner completes via a pasted bunker:// URL", async () => {
  const remoteSk = generateSecretKey();
  const remotePubkey = getPublicKey(remoteSk);
  const relays = ["wss://relay.test"];
  const bunkerUrl = `bunker://${remotePubkey}?relay=${
    encodeURIComponent(relays[0])
  }&secret=conn-secret`;

  const pool = new FakeRemotePool(remoteSk, remotePubkey);
  const stdin = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(`${bunkerUrl}\n`));
      controller.close();
    },
  });

  const result = await connectRemoteSigner({
    relays,
    stdin,
    pool: pool as unknown as AbstractSimplePool,
    print: () => {},
    timeoutMs: 5000,
  });

  assertEquals(result.pubkey, remotePubkey);
  assertEquals(result.relays, relays);

  const decoded = decodeNbunksec(result.nbunksec);
  assertEquals(decoded.pubkey, remotePubkey);
  assertEquals(decoded.relays, relays);
  assertEquals(decoded.secret, "conn-secret");
  assertEquals(/^[0-9a-f]{64}$/.test(decoded.localKey), true);
  // The stored local key is the ephemeral client key, never the remote key.
  assert(decoded.localKey !== bytesToHex(remoteSk));
});

/** Print sink that hands the printed nostrconnect:// secret to the fake signer, as scanning the QR would. */
function scanPrintedUri(pool: FakeRemotePool): (line: string) => void {
  return (line) => {
    if (line.startsWith("nostrconnect://")) {
      pool.connectSecret = new URL(line).searchParams.get("secret") ?? undefined;
    }
  };
}

Deno.test("connectRemoteSigner completes QR flow when the signer echoes the connect secret", async () => {
  const remoteSk = generateSecretKey();
  const remotePubkey = getPublicKey(remoteSk);
  const userSk = generateSecretKey();
  const userPubkey = getPublicKey(userSk);
  const relays = ["wss://relay.test"];
  const pool = new FakeRemotePool(remoteSk, remotePubkey, userPubkey, { autoAck: true });
  const stdin = new ReadableStream<Uint8Array>();

  const result = await connectRemoteSigner({
    relays,
    stdin,
    pool: pool as unknown as AbstractSimplePool,
    print: scanPrintedUri(pool),
    timeoutMs: 5000,
  });

  assertEquals(result.pubkey, userPubkey);
  assertEquals(result.relays, relays);

  const decoded = decodeNbunksec(result.nbunksec);
  assertEquals(decoded.pubkey, remotePubkey);
  assertEquals(decoded.relays, relays);
  assert(pool.connectSecret !== undefined);
  assertEquals(decoded.secret, pool.connectSecret);
  assertEquals(/^[0-9a-f]{64}$/.test(decoded.localKey), true);
  assert(decoded.localKey !== bytesToHex(remoteSk));
});

Deno.test("connectRemoteSigner ignores a QR connect reply that does not echo the connect secret", async () => {
  const remoteSk = generateSecretKey();
  const remotePubkey = getPublicKey(remoteSk);
  // A bare "ack" proves nothing about who scanned the QR, so applesauce v7 drops it rather than pairing.
  const pool = new FakeRemotePool(remoteSk, remotePubkey, remotePubkey, {
    autoAck: true,
    connectResult: "ack",
  });

  let message = "";
  try {
    await connectRemoteSigner({
      relays: ["wss://relay.test"],
      stdin: new ReadableStream<Uint8Array>(),
      pool: pool as unknown as AbstractSimplePool,
      print: scanPrintedUri(pool),
      timeoutMs: 300,
    });
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assertEquals(message, "Remote signer connection timed out");
});
