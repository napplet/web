/** CONFIG_DIR constant used by shared CLI type helpers. */
export const CONFIG_DIR = ".napplet";
/** CONFIG_FILE constant used by shared CLI type helpers. */
export const CONFIG_FILE = "config.yaml";

/** NAPPLET_KIND_SNAPSHOT constant used by shared CLI type helpers. */
export const NAPPLET_KIND_SNAPSHOT = 5129;
/** NAPPLET_KIND_ROOT constant used by shared CLI type helpers. */
export const NAPPLET_KIND_ROOT = 15129;
/** NAPPLET_KIND_NAMED constant used by shared CLI type helpers. */
export const NAPPLET_KIND_NAMED = 35129;

/** DeployTargetKind union used by shared CLI type helpers. */
export type DeployTargetKind = "root" | "named" | "snapshot";

/** Authoring pair emitted as independent z/i advertisements in current events. */
export interface NappletArchetypeConvention {
  slug: string;
  convention: string;
  params?: string[];
}

/** Normalized deployment metadata; JSON input also accepts convention URI strings in archetypes. */
export interface NappletDeployMetadata {
  /** Source URL override; false suppresses embedded and inferred source tags. */
  source?: string | false;
  /** Full lowercase-hex Git commit ID pinning the `source` repository (NIP-5D §Source). */
  sourceCommit?: string;
  /** Independently downloadable source archive (NIP-5D §Source). */
  sourceArchive?: { url: string; sha256: string; mimeType: string };
  name?: string;
  title?: string;
  description?: string;
  archetypes?: NappletArchetypeConvention[];
  /** Lowercase topic hashtags published as `["t", topic]` tags so clients can discover the napplet. */
  topics?: string[];
  requires?: string[];
  optional?: string[];
  /** Local PNG/JPEG/WebP files published as `screenshot` tags, in order (NIP-5D §Presentation media). */
  screenshots?: Array<{ path: string; alt?: string }>;
  /** Local WebM/MP4 file published as the single `preview` tag. */
  preview?: { path: string; alt?: string; duration?: number };
}

/** NappletConfig shape used by shared CLI type helpers. */
export interface NappletConfig {
  "$schema"?: string;
  version: 1;
  sourceDir: string;
  relays: string[];
  blossomServers: string[];
  defaultTarget: DeployTargetKind;
  bunkerPubkey?: string;
  named?: string[];
  metadata?: NappletDeployMetadata;
  zapstore?: ZapstoreConfig;
  /** Also publish events to the signer's NIP-65 write relays (default true). */
  outbox?: boolean;
  /** Also mirror blobs to the signer's BUD-03 Blossom servers (default true). */
  mirror?: boolean;
  discover?: {
    enabled: boolean;
    roots: string[];
  };
  signing?: {
    mode: "interactive" | "ci";
    keyReference?: string;
    pubkey?: string;
    relays?: string[];
  };
  conformance?: {
    command: string;
  };
  paja?: {
    command: string;
  };
}

/** Optional application listing, separate from the NIP-5D manifest. */
export interface ZapstoreConfig {
  enabled?: boolean;
  id: string;
  name: string;
  description?: string;
  summary?: string;
  icon?: string;
  images?: string[];
  website?: string;
  repository?: string;
  license?: string;
  tags?: string[];
}

/** NappletCandidate shape used by shared CLI type helpers. */
export interface NappletCandidate {
  name: string;
  dir: string;
  indexHtml: string;
  manifestPath?: string;
  /** Author head identifier used when deployment names are not configured. */
  publishingId?: string;
}

/** DeploySelection shape used by shared CLI type helpers. */
export interface DeploySelection {
  root: boolean;
  names: string[];
  snapshot: boolean;
}

/** DeployPlanItem shape used by shared CLI type helpers. */
export interface DeployPlanItem {
  candidate: NappletCandidate;
  target: DeployTargetKind;
  kind: number;
  dTag?: string;
  snapshotSource?: SnapshotDeploySource;
}

/** DeployPlan shape used by shared CLI type helpers. */
export interface DeployPlan {
  configPath: string;
  items: DeployPlanItem[];
}

/** SnapshotDeploySource shape used by shared CLI type helpers. */
export interface SnapshotDeploySource {
  target: Exclude<DeployTargetKind, "snapshot">;
  kind: typeof NAPPLET_KIND_ROOT | typeof NAPPLET_KIND_NAMED;
  dTag?: string;
}

/** NostrEventTemplate shape used by shared CLI type helpers. */
export interface NostrEventTemplate {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

/** SignedNostrEvent shape used by shared CLI type helpers. */
export interface SignedNostrEvent extends NostrEventTemplate {
  id: string;
  pubkey: string;
  sig: string;
}

/** ManifestFileMapping shape used by shared CLI type helpers. */
export interface ManifestFileMapping {
  path: string;
  sha256: string;
  /** In-memory blob recovered from an HTML data URL; no file is written. */
  data?: Uint8Array;
  mimeType?: string;
}

/** DeployManifestTemplate shape used by shared CLI type helpers. */
export interface DeployManifestTemplate {
  item: DeployPlanItem;
  files: ManifestFileMapping[];
  artifactHash?: string;
  format?: import("./manifest-format.ts").ManifestFormat;
  template?: NostrEventTemplate;
  signedEvent?: SignedNostrEvent;
  skippedReason?: string;
}

/** SigningMethod union used by shared CLI type helpers. */
export type SigningMethod =
  | { type: "none" }
  | { type: "private-key"; source: "sec-flag"; format: "nsec" | "hex" }
  | { type: "bunker"; source: "sec-flag"; format: "nbunksec" | "bunker-url" }
  | { type: "prompt"; source: "prompt-sec" }
  | { type: "stored"; source: "config"; keyReference: string }
  | { type: "bunker-pubkey"; source: "config"; pubkey: string; relays: string[] }
  | { type: "ci-revocable"; source: "environment"; keyReference: string };
