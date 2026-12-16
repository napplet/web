import {
  blossomServersFrom,
  fetchUserDeployTargets,
  NIP65_RELAY_LIST_KIND,
  outboxRelaysFrom,
} from "../src/user-lists.ts";
import { BLOSSOM_SERVER_LIST_KIND } from "../src/suggestions.ts";
import { assertEquals } from "./assert.ts";

const pubkey = "a".repeat(64);

function fakePool(events: unknown[] | Error) {
  const queries: { relays: string[]; filter: Record<string, unknown> }[] = [];
  return {
    queries,
    pool: {
      querySync: (relays: string[], filter: Record<string, unknown>) => {
        queries.push({ relays, filter });
        return events instanceof Error ? Promise.reject(events) : Promise.resolve(events);
      },
    },
  };
}

Deno.test("outboxRelaysFrom keeps unmarked and write relays only", () => {
  assertEquals(outboxRelaysFrom({
    tags: [
      ["r", "wss://both.example"],
      ["r", "wss://write.example", "write"],
      ["r", "wss://read.example", "read"],
      ["r", "https://not-a-relay.example"],
      ["r", "wss://both.example/"],
      ["p", "wss://ignored.example"],
    ],
  }), ["wss://both.example", "wss://write.example"]);
});

Deno.test("blossomServersFrom keeps valid server origins in order", () => {
  assertEquals(blossomServersFrom({
    tags: [
      ["server", "https://first.example"],
      ["server", "https://first.example/"],
      ["server", "https://with.path.example/files"],
      ["server", "ftp://nope.example"],
      ["server", "https://second.example/"],
    ],
  }), ["https://first.example", "https://second.example/"]);
});

Deno.test("fetchUserDeployTargets uses the newest lists and drops configured targets", async () => {
  const { pool, queries } = fakePool([
    { kind: NIP65_RELAY_LIST_KIND, pubkey, created_at: 1, tags: [["r", "wss://old.example"]] },
    { kind: NIP65_RELAY_LIST_KIND, pubkey, created_at: 2, tags: [["r", "wss://relay.example/"], ["r", "wss://new.example"]] },
    { kind: BLOSSOM_SERVER_LIST_KIND, pubkey, created_at: 5, tags: [["server", "https://blob.example"], ["server", "https://mine.example"]] },
    { kind: BLOSSOM_SERVER_LIST_KIND, pubkey: "b".repeat(64), created_at: 9, tags: [["server", "https://someone-else.example"]] },
  ]);

  const targets = await fetchUserDeployTargets(pubkey, {
    relays: ["wss://relay.example"],
    blossomServers: ["https://blob.example/"],
    lookupRelays: ["wss://index.example"],
    pool,
  });

  assertEquals(targets, { outboxRelays: ["wss://new.example"], mirrorServers: ["https://mine.example"], warnings: [] });
  assertEquals(queries[0].relays, ["wss://relay.example", "wss://index.example"]);
  assertEquals(queries[0].filter, { kinds: [NIP65_RELAY_LIST_KIND, BLOSSOM_SERVER_LIST_KIND], authors: [pubkey] });
});

Deno.test("fetchUserDeployTargets reports missing lists and honours toggles", async () => {
  const { pool, queries } = fakePool([]);
  const targets = await fetchUserDeployTargets(pubkey, {
    relays: [],
    blossomServers: [],
    mirror: false,
    lookupRelays: ["wss://index.example"],
    pool,
  });
  assertEquals(targets.warnings, ["no NIP-65 relay list (kind 10002) found for the signer"]);
  assertEquals(queries[0].filter.kinds, [NIP65_RELAY_LIST_KIND]);

  const none = fakePool([]);
  assertEquals(
    await fetchUserDeployTargets(pubkey, { relays: [], blossomServers: [], outbox: false, mirror: false, pool: none.pool }),
    { outboxRelays: [], mirrorServers: [], warnings: [] },
  );
  assertEquals(none.queries.length, 0);
});

Deno.test("fetchUserDeployTargets turns a lookup failure into a warning", async () => {
  const { pool } = fakePool(new Error("boom"));
  const targets = await fetchUserDeployTargets(pubkey, { relays: [], blossomServers: [], lookupRelays: ["wss://x.example"], pool });
  assertEquals(targets.outboxRelays, []);
  assertEquals(targets.mirrorServers, []);
  assertEquals(targets.warnings, ["could not look up the signer's relay and server lists: boom"]);
});
