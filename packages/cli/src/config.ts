import { normalizeSourceOverride } from "./repository-source.ts";
import {
  normalizePreviewConfig, normalizeScreenshotConfigs, normalizeSourceArchive, normalizeSourceCommit,
} from "./manifest-media.ts";
import {
  CONFIG_DIR,
  CONFIG_FILE,
  type DeployTargetKind,
  type NappletArchetypeConvention,
  type NappletConfig,
  type NappletDeployMetadata,
} from "./types.ts";
import { joinPath, resolvePath } from "./path.ts";
import {
  configDocumentData, parseConfigDocument, readConfigText, renderConfigYaml,
  requireYamlConfig, writeConfigText, yamlConfigPath,
} from "./config-storage.ts";
import { normalizeDTag } from "./manifest.ts";
import { normalizeZapstoreConfig } from "./zapstore.ts";

/** DEFAULT_CONFIG constant used by configuration helpers. */
export const DEFAULT_CONFIG: NappletConfig = {
  version: 1,
  sourceDir: ".",
  relays: [],
  blossomServers: [],
  defaultTarget: "named",
  named: [],
  discover: {
    enabled: true,
    roots: ["."],
  },
  signing: {
    mode: "interactive",
  },
  conformance: {
    command: "napplet-conformance",
  },
  paja: {
    command: "kehto",
  },
};

/** default config helper for configuration. */
export function defaultConfig(overrides: Partial<NappletConfig> = {}): NappletConfig {
  const metadata = overrides.metadata
    ? {
      ...overrides.metadata,
      archetypes: overrides.metadata.archetypes?.map((convention) => ({ ...convention })),
      topics: overrides.metadata.topics ? [...overrides.metadata.topics] : undefined,
      screenshots: overrides.metadata.screenshots?.map((entry) => ({ ...entry })),
      preview: overrides.metadata.preview ? { ...overrides.metadata.preview } : undefined,
    }
    : undefined;
  return {
    ...DEFAULT_CONFIG,
    ...overrides,
    relays: overrides.relays ?? [...DEFAULT_CONFIG.relays],
    blossomServers: overrides.blossomServers ?? [...DEFAULT_CONFIG.blossomServers],
    named: metadata?.name ? [metadata.name] : overrides.named ?? [...(DEFAULT_CONFIG.named ?? [])],
    metadata,
    discover: {
      ...DEFAULT_CONFIG.discover,
      ...overrides.discover,
      enabled: overrides.discover?.enabled ?? DEFAULT_CONFIG.discover?.enabled ?? true,
      roots: overrides.discover?.roots ?? [...(DEFAULT_CONFIG.discover?.roots ?? ["."])],
    },
    signing: {
      ...DEFAULT_CONFIG.signing,
      ...overrides.signing,
      mode: overrides.signing?.mode ?? DEFAULT_CONFIG.signing?.mode ?? "interactive",
    },
    conformance: {
      ...DEFAULT_CONFIG.conformance,
      ...overrides.conformance,
      command: overrides.conformance?.command ?? DEFAULT_CONFIG.conformance?.command ??
        "napplet-conformance",
    },
    paja: {
      ...DEFAULT_CONFIG.paja,
      ...overrides.paja,
      command: overrides.paja?.command ?? DEFAULT_CONFIG.paja?.command ?? "kehto",
    },
  };
}

/** config path helper for configuration. */
export function configPath(cwd: string = Deno.cwd()): string {
  return joinPath(cwd, CONFIG_DIR, CONFIG_FILE);
}

/** read config helper for configuration. */
export async function readConfig(path: string = configPath()): Promise<NappletConfig | null> {
  await requireYamlConfig(path);
  path = yamlConfigPath(path);
  const raw = await readConfigText(path);
  return raw === null ? null : normalizeConfig(configDocumentData(parseConfigDocument(raw, path), path));
}

/** write config helper for configuration. */
export async function writeConfig(
  config: NappletConfig,
  path: string = configPath(),
): Promise<void> {
  await requireYamlConfig(path);
  path = yamlConfigPath(path);
  const previous = await readConfigText(path);
  const mode = previous === null ? undefined : (await Deno.stat(path)).mode ?? undefined;
  await writeConfigText(path, renderConfigYaml(normalizeConfig(config), previous, path), { mode });
}

/** init config helper for configuration. */
export async function initConfig(
  options: {
    cwd?: string;
    path?: string;
    force?: boolean;
    sourceDir?: string;
    relays?: string[];
    blossomServers?: string[];
    named?: string[];
    defaultTarget?: DeployTargetKind;
    metadata?: NappletDeployMetadata;
  } = {},
): Promise<{ path: string; config: NappletConfig; created: boolean }> {
  const cwd = options.cwd ?? Deno.cwd();
  const path = options.path ?? configPath(cwd);
  const existing = await readConfig(path);
  if (existing && !options.force) {
    return { path: yamlConfigPath(path), config: existing, created: false };
  }

  const config = defaultConfig({
    sourceDir: options.sourceDir ?? ".",
    relays: options.relays ?? [],
    blossomServers: options.blossomServers ?? [],
    named: options.named ?? [],
    defaultTarget: options.defaultTarget ?? "named",
    metadata: options.metadata,
  });
  await writeConfig(config, path);
  return { path: yamlConfigPath(path), config, created: true };
}

/** normalize config helper for configuration. */
export function normalizeConfig(input: unknown): NappletConfig {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Config must be an object");
  }
  const value = input as Partial<NappletConfig>;
  if (value.version !== undefined && value.version !== 1) {
    throw new Error(`Unsupported .napplet config version: ${value.version}`);
  }
  if (value.defaultTarget && !["root", "named", "snapshot"].includes(value.defaultTarget)) {
    throw new Error(`Invalid defaultTarget: ${value.defaultTarget}`);
  }
  const metadata = normalizeMetadata(value.metadata);
  const named = metadata?.name ? [metadata.name] : stringArray(value.named, "named");
  return defaultConfig({
    ...value,
    version: 1,
    sourceDir: typeof value.sourceDir === "string" ? value.sourceDir : ".",
    relays: stringArray(value.relays, "relays"),
    blossomServers: stringArray(value.blossomServers, "blossomServers"),
    bunkerPubkey: typeof value.bunkerPubkey === "string" ? value.bunkerPubkey : undefined,
    named,
    metadata,
    zapstore: normalizeZapstoreConfig(value.zapstore),
    outbox: optionalBoolean(value.outbox, "outbox"),
    mirror: optionalBoolean(value.mirror, "mirror"),
    discover: value.discover
      ? {
        enabled: value.discover.enabled ?? true,
        roots: stringArray(value.discover.roots, "discover.roots"),
      }
      : undefined,
    signing: value.signing
      ? {
        mode: value.signing.mode === "ci" ? "ci" : "interactive",
        keyReference: typeof value.signing.keyReference === "string"
          ? value.signing.keyReference
          : undefined,
        pubkey: typeof value.signing.pubkey === "string" ? value.signing.pubkey : undefined,
        relays: value.signing.relays === undefined
          ? undefined
          : stringArray(value.signing.relays, "signing.relays"),
      }
      : undefined,
  });
}

/**
 * Normalize a convention URI, accepting the older role-prefixed CLI input.
 * @param value Queryless convention URI or legacy role-prefixed CLI value.
 * @returns The role and convention used for manifest advertisements.
 * @example parseArchetypeConvention("napplet:note/open")
 */
export function parseArchetypeConvention(value: string): NappletArchetypeConvention {
  value = value.trim();
  if (value.startsWith("napplet:")) return normalizeArchetypeConvention(value, "archetype");
  const separator = value.indexOf(":");
  const slug = separator === -1 ? "" : value.slice(0, separator).trim();
  const convention = separator === -1 ? "" : value.slice(separator + 1).trim();
  return normalizeArchetypeConvention({ slug, convention }, "archetype");
}

/** Normalize and deduplicate CLI archetype values. */
export function parseArchetypeConventions(values: readonly string[]): NappletArchetypeConvention[] {
  const conventions = values.map(parseArchetypeConvention);
  const seen = new Set<string>();
  return conventions.filter((convention) => {
    const key = `${convention.slug}\0${convention.convention}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Normalize topic hashtags for `t` tags: trim, drop a leading `#`, lowercase, and deduplicate.
 * @param values Topic strings from config, flags, or the init wizard.
 * @param field Field name used in validation errors.
 * @returns Ordered, unique, lowercase topics.
 * @example normalizeTopics(["#Nostr", "notes", "nostr"]) // ["nostr", "notes"]
 */
export function normalizeTopics(values: readonly string[], field = "topic"): string[] {
  const topics: string[] = [];
  for (const value of values) {
    const topic = value.trim().replace(/^#/, "").toLowerCase();
    if (topic === "" || /\s/.test(topic)) {
      throw new Error(`${field} entries must be non-empty single words (got ${JSON.stringify(value)})`);
    }
    if (!topics.includes(topic)) topics.push(topic);
  }
  return topics;
}

function normalizeMetadata(value: unknown): NappletDeployMetadata | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("metadata must be an object");
  }
  const metadata = value as Partial<NappletDeployMetadata>;
  const name = optionalString(metadata.name, "metadata.name");
  const title = optionalString(metadata.title, "metadata.title");
  const description = optionalString(metadata.description, "metadata.description", true);
  if (name) normalizeDTag(name);
  let archetypes: NappletArchetypeConvention[] | undefined;
  if (metadata.archetypes !== undefined) {
    if (!Array.isArray(metadata.archetypes)) {
      throw new Error("metadata.archetypes must be an array");
    }
    archetypes = metadata.archetypes.map((convention, index) =>
      normalizeArchetypeConvention(convention, `metadata.archetypes[${index}]`)
    );
  }
  return {
    name,
    title,
    description,
    source: normalizeSourceOverride(metadata.source),
    sourceCommit: normalizeSourceCommit(metadata.sourceCommit),
    sourceArchive: normalizeSourceArchive(metadata.sourceArchive),
    archetypes,
    topics: metadata.topics === undefined
      ? undefined
      : normalizeTopics(stringArray(metadata.topics, "metadata.topics"), "metadata.topics"),
    requires: metadata.requires === undefined ? undefined : stringArray(metadata.requires, "metadata.requires"),
    optional: metadata.optional === undefined ? undefined : stringArray(metadata.optional, "metadata.optional"),
    screenshots: normalizeScreenshotConfigs(metadata.screenshots, "metadata.screenshots"),
    preview: normalizePreviewConfig(metadata.preview),
  };
}

function normalizeArchetypeConvention(
  value: unknown,
  field: string,
): NappletArchetypeConvention {
  if (typeof value === "string") {
    const convention = value.trim();
    value = { slug: /^napplet:([^/]+)\//.exec(convention)?.[1], convention };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${field} must be a convention URI (for example napplet:note/open) or an object with slug and convention`);
  }
  const conventionValue = value as Partial<NappletArchetypeConvention>;
  const slug = optionalString(conventionValue.slug, `${field}.slug`);
  const convention = optionalString(conventionValue.convention, `${field}.convention`);
  if (convention && /^NAP-[1-9][0-9]*$/.test(convention)) {
    throw new Error(`${field} convention must use napplet:<archetype>/<intent>, not a numbered NAP identifier`);
  }
  if (!convention) {
    throw new Error(`${field} convention must use queryless napplet:<archetype>/<intent>`);
  }
  const conventionMatch = /^napplet:([^/?#\s]+)\/([^/?#\s]+)$/.exec(convention);
  if (!conventionMatch) {
    throw new Error(`${field} convention must use queryless napplet:<archetype>/<intent>`);
  }
  if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error(`${field} slug must contain lowercase letters, numbers, and hyphens`);
  }
  return { slug, convention, ...(conventionValue.params === undefined ? {} : { params: stringArray(conventionValue.params, `${field}.params`) }) };
}

function optionalString(value: unknown, field: string, allowEmpty = false): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  const normalized = value.trim();
  if (!allowEmpty && normalized === "") throw new Error(`${field} cannot be empty`);
  return normalized === "" ? undefined : normalized;
}

/** resolve configured source helper for configuration. */
export function resolveConfiguredSource(
  config: NappletConfig,
  cwd: string = Deno.cwd(),
): string {
  return resolvePath(cwd, config.sourceDir);
}

/** set signing key reference helper for configuration. */
export function setSigningKeyReference(config: NappletConfig, keyReference: string): NappletConfig {
  if (keyReference.trim() === "") throw new Error("keyReference cannot be empty");
  return defaultConfig({
    ...config,
    signing: {
      ...config.signing,
      mode: "interactive",
      keyReference,
    },
  });
}

/** set signing remote helper for interactive NIP-46 configuration. */
export function setSigningRemote(
  config: NappletConfig,
  options: {
    pubkey: string;
    keyReference?: string;
    relays?: string[];
  },
): NappletConfig {
  if (options.pubkey.trim() === "") throw new Error("pubkey cannot be empty");
  if (options.keyReference !== undefined && options.keyReference.trim() === "") {
    throw new Error("keyReference cannot be empty");
  }
  return defaultConfig({
    ...config,
    bunkerPubkey: options.pubkey,
    signing: {
      ...config.signing,
      mode: "interactive",
      keyReference: options.keyReference,
      pubkey: options.pubkey,
      relays: options.relays ?? config.signing?.relays,
    },
  });
}

function stringArray(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be an array`);
  for (const entry of value) {
    if (typeof entry !== "string") throw new Error(`${field} must contain only strings`);
  }
  return value;
}

function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new Error(`${field} must be true or false`);
  return value;
}
