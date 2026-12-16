import type { Event as NostrToolsEvent } from "nostr-tools/core";
import { collectDeployFilePayloads, mirrorFilesToServers, uploadFilesToServers } from "./blossom-upload.ts";
import type { ServerUploadResult, UploadResultProgress } from "./blossom-upload.ts";
import { networkRelayPool } from "./network.ts";
import type { NappletSigner } from "./signing.ts";
import type { DeployManifestTemplate, SignedNostrEvent } from "./types.ts";
import type { ZapstorePublication } from "./zapstore.ts";

export {
  collectDeployFilePayloads,
  createUploadAuthorization,
  mirrorFilesToServers,
  uploadFilesToServers,
} from "./blossom-upload.ts";
export type { DeployFilePayload, ServerUploadResult } from "./blossom-upload.ts";

export interface NetworkDeployConfig {
  relays: string[];
  blossomServers: string[];
}

export interface RelayPublishResult {
  relay: string;
  eventId: string;
  success: boolean;
  error?: string;
}

export interface UploadSummary {
  servers: number;
  serversFullyUploaded: number;
  totalUploads: number;
  failedUploads: number;
}

export interface NetworkDeployResult {
  uploaded: ServerUploadResult[];
  published: RelayPublishResult[];
  uploadSummary: UploadSummary;
  additionalEventIds?: string[];
  /** Best-effort copies on the signer's BUD-03 Blossom servers. */
  mirrored?: ServerUploadResult[];
  /** Best-effort publishes to the signer's NIP-65 write relays. */
  outboxPublished?: RelayPublishResult[];
  /** Notes about signer lists that could not be found or read. */
  userListWarnings?: string[];
}

/** Extra best-effort targets from the signer's own NIP-65 and BUD-03 lists. */
export interface UserListTargets {
  outboxRelays: string[];
  mirrorServers: string[];
  warnings?: string[];
}

export type NetworkDeployProgress =
  | { type: "upload:start"; files: number; servers: number; totalUploads: number }
  | UploadResultProgress
  | { type: "upload:complete"; summary: UploadSummary }
  | { type: "publish:start"; events: number; relays: number; totalPublishes: number }
  | {
    type: "publish:event";
    completedEvents: number;
    events: number;
    eventId: string;
    results: RelayPublishResult[];
  }
  | { type: "publish:skipped"; summary: UploadSummary }
  | { type: "publish:complete"; results: RelayPublishResult[] }
  | { type: "mirror:start"; files: number; servers: string[]; totalUploads: number }
  | { type: "mirror:result"; completedUploads: number; totalUploads: number; result: ServerUploadResult }
  | { type: "mirror:complete"; results: ServerUploadResult[] }
  | { type: "outbox:start"; events: number; relays: string[] }
  | { type: "outbox:complete"; results: RelayPublishResult[] };

export interface NetworkDeployOptions {
  application?: ZapstorePublication;
  fetch?: typeof fetch;
  publish?: RelayPublisher;
  now?: () => number;
  onProgress?: (progress: NetworkDeployProgress) => void;
  /** Signer list targets; mirroring and outbox publishing run only when given. */
  userLists?: UserListTargets;
}

export type RelayPublisher = (
  relays: string[],
  event: SignedNostrEvent,
) => Promise<RelayPublishResult[]>;

/**
 * Resolve upload destinations from explicit config, then manifest publishing hints.
 * @param manifests Resolved deploy manifests.
 * @param configured Explicit upload destinations, if any.
 * @returns The destinations used for uploads and displayed in deployment reports.
 * @example resolveDeployServers(manifests, ["https://blossom.example"])
 */
export function resolveDeployServers(
  manifests: readonly DeployManifestTemplate[],
  configured: readonly string[],
): string[] {
  const servers = configured.length ? [...configured] : [
    ...new Set(
      manifests.flatMap((manifest) =>
        (manifest.signedEvent ?? manifest.template)?.tags.filter((tag) => tag[0] === "server").map((
          tag,
        ) => tag[1]) ?? []
      ),
    ),
  ];
  // NIP-5D Manifest: server tags hint Blossom origins, not arbitrary request URLs.
  // Validate the entire selected list before any upload or authorization signing.
  return servers.map((server, index) => {
    if (!isServerOrigin(server)) {
      const source = configured.length ? "blossomServers config" : "manifest server hints";
      throw new Error(
        `Invalid Blossom server at ${source}[${index}]: expected a non-empty HTTP(S) origin ` +
          "without credentials, a path, a query or a fragment (a trailing slash is allowed)",
      );
    }
    return server;
  });
}

/**
 * Check that a value is a bare HTTP(S) Blossom origin.
 * @param value Candidate server URL.
 * @returns True for an origin without credentials, path, query, or fragment.
 * @example isServerOrigin("https://cdn.example") // true
 */
export function isServerOrigin(value: unknown): value is string {
  // Check syntax before URL parsing, which silently repairs slashes and strips controls.
  if (typeof value !== "string" || !/^https?:\/\/[^\s/\\?#@]+\/?$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password && url.pathname === "/" &&
      !url.search && !url.hash;
  } catch {
    return false;
  }
}

export async function executeNetworkDeploy(
  manifests: readonly DeployManifestTemplate[],
  config: NetworkDeployConfig,
  signer: NappletSigner,
  options: NetworkDeployOptions = {},
): Promise<NetworkDeployResult> {
  const servers = resolveDeployServers(manifests, config.blossomServers);
  if (servers.length === 0) {
    throw new Error(
      "Network deploy requires at least one blossom server in .napplet config or manifest hints",
    );
  }
  if (config.relays.length === 0) {
    throw new Error("Network deploy requires at least one relay in .napplet config");
  }
  const events = signedEvents(manifests);
  if (events.length === 0) {
    throw new Error("Network deploy requires at least one signed manifest event");
  }
  const files = await collectDeployFilePayloads(manifests);
  const application = options.application;
  if (application && !application.signedEvent) throw new Error("Zapstore application event must be signed");
  const additionalEventIds = application?.signedEvent ? [application.signedEvent.id] : [];
  for (const file of application?.files ?? []) {
    if (!files.some((existing) => existing.sha256 === file.sha256)) files.push(file);
  }
  options.onProgress?.({
    type: "upload:start",
    files: files.length,
    servers: servers.length,
    totalUploads: files.length * servers.length,
  });
  const uploaded = await uploadFilesToServers(files, servers, signer, options);
  const uploadSummary = summarizeUploads(uploaded, servers);
  options.onProgress?.({ type: "upload:complete", summary: uploadSummary });
  if (uploadSummary.serversFullyUploaded === 0) {
    // Publish only when at least one server holds every blob referenced by the
    // manifests. Individual mirror failures reduce redundancy but do not make the
    // deployed files unavailable.
    console.error(
      `[deploy] skipping relay publish: ${uploadSummary.serversFullyUploaded}/` +
        `${uploadSummary.servers} servers fully uploaded ` +
        `(${uploadSummary.failedUploads}/${uploadSummary.totalUploads} uploads failed).`,
    );
    for (const failed of uploaded.filter((result) => !result.success)) {
      console.error(`[deploy]   ${failed.server} ${failed.file}: ${failed.error ?? "failed"}`);
    }
    options.onProgress?.({ type: "publish:skipped", summary: uploadSummary });
    return {
      uploaded,
      published: [],
      uploadSummary,
      additionalEventIds,
    };
  }
  const publish = options.publish ?? publishEventWithSimplePool;
  // Make metadata available before clients discover manifests that reference it.
  if (application?.signedEvent) events.unshift(application.signedEvent);
  const published: RelayPublishResult[] = [];
  options.onProgress?.({
    type: "publish:start",
    events: events.length,
    relays: config.relays.length,
    totalPublishes: events.length * config.relays.length,
  });
  let completedEvents = 0;
  for (const event of events) {
    const mediaUnavailable = event === application?.signedEvent && application.mediaServer &&
      application.files.some((file) => !uploaded.some((upload) =>
        upload.server === application.mediaServer && upload.sha256 === file.sha256 && upload.success
      ));
    const results = mediaUnavailable
      ? config.relays.map((relay) => ({ relay, eventId: event.id, success: false,
        error: "Zapstore publish skipped: images unavailable at their declared Blossom URLs" }))
      : await publish(config.relays, event);
    completedEvents += 1;
    published.push(...results);
    options.onProgress?.({
      type: "publish:event",
      completedEvents,
      events: events.length,
      eventId: event.id,
      results,
    });
  }
  options.onProgress?.({ type: "publish:complete", results: published });
  // Repeat to the outbox only what the configured relays accepted, so a skipped
  // Zapstore event (images unavailable) is not published there either.
  const accepted = events.filter((event) => published.some((result) => result.eventId === event.id && result.success));
  const extra = await deployToUserLists(files, servers, uploaded, accepted, signer, publish, options);
  return { uploaded, published, uploadSummary, additionalEventIds, ...extra };
}

async function deployToUserLists(
  files: Awaited<ReturnType<typeof collectDeployFilePayloads>>,
  servers: readonly string[],
  uploaded: readonly ServerUploadResult[],
  events: readonly SignedNostrEvent[],
  signer: NappletSigner,
  publish: RelayPublisher,
  options: NetworkDeployOptions,
): Promise<Pick<NetworkDeployResult, "mirrored" | "outboxPublished" | "userListWarnings">> {
  const lists = options.userLists;
  if (!lists) return {};
  const mirrorServers = lists.mirrorServers.filter((server) => !servers.includes(server));
  const outboxRelays = lists.outboxRelays;
  let mirrored: ServerUploadResult[] = [];
  if (mirrorServers.length) {
    // BUD-04 source: the first configured server that confirmed holding the blob.
    const sources = new Map<string, string>();
    for (const result of uploaded) {
      if (result.success && !sources.has(result.sha256)) sources.set(result.sha256, result.server);
    }
    options.onProgress?.({
      type: "mirror:start",
      files: files.length,
      servers: mirrorServers,
      totalUploads: files.length * mirrorServers.length,
    });
    mirrored = await mirrorFilesToServers(files, mirrorServers, (sha256) => sources.get(sha256), signer, {
      fetch: options.fetch,
      now: options.now,
      onProgress: (progress) => options.onProgress?.({ ...progress, type: "mirror:result" }),
    });
    options.onProgress?.({ type: "mirror:complete", results: mirrored });
  }
  const outboxPublished: RelayPublishResult[] = [];
  if (outboxRelays.length && events.length) {
    options.onProgress?.({ type: "outbox:start", events: events.length, relays: outboxRelays });
    for (const event of events) {
      try {
        outboxPublished.push(...await publish(outboxRelays, event));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        outboxPublished.push(...outboxRelays.map((relay) => ({ relay, eventId: event.id, success: false, error: message })));
      }
    }
    options.onProgress?.({ type: "outbox:complete", results: outboxPublished });
  }
  return { mirrored, outboxPublished, userListWarnings: [...(lists.warnings ?? [])] };
}

function summarizeUploads(
  uploaded: readonly ServerUploadResult[],
  servers: readonly string[],
): UploadSummary {
  const failedUploads = uploaded.filter((result) => !result.success).length;
  const serversFullyUploaded =
    servers.filter((server) =>
      uploaded.some((result) => result.server === server) &&
      uploaded.every((result) => result.server !== server || result.success)
    ).length;
  return {
    servers: servers.length,
    serversFullyUploaded,
    totalUploads: uploaded.length,
    failedUploads,
  };
}

export function networkDeploySucceeded(
  result: NetworkDeployResult,
  manifests: readonly DeployManifestTemplate[],
): boolean {
  const eventIds = [...signedEvents(manifests).map((event) => event.id), ...(result.additionalEventIds ?? [])];
  return result.uploadSummary.serversFullyUploaded > 0 && eventIds.length > 0 &&
    eventIds.every((eventId) =>
      result.published.some((publish) => publish.eventId === eventId && publish.success)
    );
}

export async function publishEventWithSimplePool(
  relays: string[],
  event: SignedNostrEvent,
): Promise<RelayPublishResult[]> {
  const pool = networkRelayPool();
  try {
    const settled = await Promise.allSettled(
      pool.publish(relays, event as NostrToolsEvent, { maxWait: 15_000 }),
    );
    return relays.map((relay, index) => {
      const result = settled[index];
      // nostr-tools resolves, rather than rejects, when it cannot reach a relay at all.
      if (result?.status === "fulfilled" && !String(result.value).startsWith("connection failure")) {
        return { relay, eventId: event.id, success: true };
      }
      if (result?.status === "fulfilled") {
        return { relay, eventId: event.id, success: false, error: String(result.value) };
      }
      const reason = result?.status === "rejected" ? result.reason : "publish did not run";
      return {
        relay,
        eventId: event.id,
        success: false,
        error: reason instanceof Error ? reason.message : String(reason),
      };
    });
  } finally {
    pool.close(relays);
    pool.destroy();
  }
}

function signedEvents(manifests: readonly DeployManifestTemplate[]): SignedNostrEvent[] {
  return manifests
    .map((manifest) => manifest.signedEvent)
    .filter((event): event is SignedNostrEvent => event !== undefined);
}
