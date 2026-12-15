import type { BlossomApi } from './blossom.js';
import type { CatalogApi } from './catalog.js';
import type { TorrentApi } from './torrent.js';
import type { GamepadApi } from './gamepad.js';
import type { NavigationApi } from './navigation.js';
import type { LlmApi } from './llm.js';
import type { SoulseekApi } from './soulseek.js';
import type { RendezvousApi } from './rendezvous.js';
import type { ShellApi } from './shell.js';
import type { RelayApi, IncApi, StorageApi, KeysApi } from './global/nostr-api.js';

export type {
  ChannelClosed,
  ChannelEvent,
  ChannelHandle,
  ChannelInfo,
  IncChannelApi,
  IncEvent,
  NappletInstanceStorage,
} from './global/nostr-api.js';
import type { MediaApi, NotifyApi } from './global/media-api.js';
import type {
  IdentityApi,
  ThemeApi,
  ConfigApi,
  ResourceApi,
} from './global/runtime-api.js';
import type { BleApi } from './ble.js';
import type { WebrtcApi } from './webrtc.js';
import type {
  CvmApi,
  OutboxApi,
  UploadApi,
  IntentApi,
  LinkApi,
  CountApi,
  ListsApi,
  SerialApi,
  FsApi,
  CommonApi,
  DmApi,
} from './global/service-api.js';

/**
 * The window.napplet global injected by a NIP-5D runtime.
 *
 * The published packages avoid global `Window` type mutation for JSR
 * compatibility. Consumers that access `window.napplet` directly can use this
 * interface in a local ambient declaration or cast:
 * ```ts
 * import type { NappletGlobal } from '@napplet/core';
 * const napplet = (window as Window & { napplet: NappletGlobal }).napplet;
 * if (napplet.relay) await napplet.relay.query([{ kinds: [1], limit: 1 }]);
 * ```
 *
 * Domain properties are optional. Presence means the runtime exposes that NAP
 * domain to the napplet; absence means the domain is unavailable.
 */
export interface NappletGlobal {
  /** Optional user-selected, runtime-mediated language model inference (NAP-LLM). */
  llm?: LlmApi;
  /** Optional low-level Blossom blob endpoints and server-list helpers. */
  blossom?: BlossomApi;
  /** Optional read-only discovery of available napplets. */
  catalog?: CatalogApi;
  /** Runtime-mediated transfers and authorized content access (NAP-TORRENT). */
  torrent?: TorrentApi;
  /** Optional runtime-mediated Soulseek discovery and downloads (NAP-SOULSEEK). */
  soulseek?: SoulseekApi;
  /** Optional cross-shell live sessions and rendezvous (NAP-RENDEZVOUS proposal). */
  rendezvous?: RendezvousApi;
  /** Optional shell-mediated controller input, scoped to this napplet’s focus. */
  gamepad?: GamepadApi;
  /** Optional shell environment; other domains work without it. */
  shell?: ShellApi;
  /**
   * NIP-01 relay operations: subscribe to events, publish events, one-shot queries.
   * Routes through the shell's relay pool via postMessage.
   */
  relay?: RelayApi;
  /**
   * Inter-napplet topic and channel communication through the runtime.
   */
  inc?: IncApi;
  /**
   * Napplet-scoped storage: async localStorage-like API proxied through the shell.
   * Each napplet's storage is isolated by identity — napplets cannot read each other's data.
   */
  storage?: StorageApi;
  /**
   * Keyboard forwarding and action keybindings: register named actions the shell
   * can bind to keys, forward unbound keystrokes to the shell, listen for
   * shell-triggered actions locally.
   *
   * @example
   * ```ts
   * // Register an action the shell can bind to a key:
   * const result = await window.napplet.keys.registerAction({
   *   id: 'editor.save', label: 'Save', defaultKey: 'Ctrl+S',
   * });
   *
   * // Listen for the bound key locally:
   * const sub = window.napplet.keys.onAction('editor.save', () => {
   *   console.log('Save triggered!');
   * });
   *
   * // Unregister when no longer needed:
   * window.napplet.keys.unregisterAction('editor.save');
   * ```
   */
  keys?: KeysApi;
  /**
   * Media session control: create sessions, report state and metadata,
   * declare capabilities, receive commands from the shell.
   *
   * @example
   * ```ts
   * // Create a media session:
   * const { sessionId } = await window.napplet.media.createSession({
   *   owner: 'napplet',
   *   metadata: { title: 'My Song', artist: 'The Artist' },
   * });
   *
   * // Report playback state:
   * window.napplet.media.reportState(sessionId, {
   *   status: 'playing', position: 42.5, duration: 240,
   * });
   *
   * // Listen for shell commands:
   * window.napplet.media.onCommand(sessionId, (action, value) => {
   *   if (action === 'pause') player.pause();
   * });
   * ```
   */
  media?: MediaApi;
  /**
   * Shell-rendered notifications: send notifications, set badge counts,
   * register channels, request permission, listen for user interaction.
   *
   * @example
   * ```ts
   * // Send a notification:
   * const { notificationId } = await window.napplet.notify.send({
   *   title: 'New message', body: 'Alice: hey!', priority: 'normal',
   * });
   *
   * // Set badge count:
   * window.napplet.notify.badge(3);
   *
   * // Listen for action clicks:
   * window.napplet.notify.onAction((notificationId, actionId) => {
   *   if (actionId === 'reply') openReply(notificationId);
   * });
   * ```
   */
  notify?: NotifyApi;
  /**
   * Read-only user identity queries: public key, profile, follows, relays,
   * lists, zaps, mutes, blocked, badges. All queries are strictly read-only --
   * no signing, encryption, or decryption.
   *
   * @example
   * ```ts
   * // Get the user's public key:
   * const pubkey = await window.napplet.identity.getPublicKey();
   *
   * // Get profile metadata:
   * const profile = await window.napplet.identity.getProfile();
   * if (profile) console.log(profile.name);
   *
   * // Get follow list:
   * const follows = await window.napplet.identity.getFollows();
   * ```
   */
  identity?: IdentityApi;
  /**
   * Read-only access to the shell's active theme (NAP-THEME).
   *
   * The shell owns theming; napplets read the current theme and react to
   * shell-pushed changes. The payload carries required colors plus optional
   * fonts, background media, and a title.
   *
   * @example
   * ```ts
   * const theme = await window.napplet.theme.get();
   * document.body.style.background = theme.colors.background;
   * const sub = window.napplet.theme.onChanged((t) => applyTheme(t));
   * ```
   */
  theme?: ThemeApi;
  /**
   * Per-napplet declarative configuration (NAP-CONFIG).
   *
   * Napplet declares a JSON Schema (typically at build time via
   * @napplet/vite-plugin's `configSchema` option, or at runtime via
   * `registerSchema`); shell renders the settings UI, validates values,
   * persists them scoped by `(dTag, aggregateHash)`, and delivers live
   * values via initial snapshot + push. Shell is the sole writer.
   *
   * @example
   * ```ts
   * // Register the schema before reading values (NAP-CONFIG has no manifest schema field):
   * await window.napplet.config.registerSchema({
   *   type: 'object',
   *   properties: { theme: { type: 'string', enum: ['light', 'dark'], default: 'dark' } },
   * });
   *
   * // Subscribe to live values (first delivery is an immediate snapshot):
   * const sub = window.napplet.config.subscribe((values) => {
   *   applyTheme(values.theme as string);
   * });
   *
   * // Deep-link into shell-owned settings UI:
   * window.napplet.config.openSettings({ section: 'appearance' });
   * ```
   */
  config?: ConfigApi;
  /**
   * Generic resource fetching: napplets request bytes by URL and the shell
   * fetches and returns a Blob. For low-level Blossom endpoint operations,
   * use the optional blossom domain.
   *
   * URL space is scheme-pluggable: shells register handlers per scheme.
   * Canonical schemes include `data:` (runtime-decoded under policy),
   * `https:` (shell-side network with policy), `blossom:<sha256>.<ext>`
   * (BUD-10 Blossom URI to bytes), `htree:` (Hashtree-verified bytes), and `nostr:` (NIP-19
   * single-hop resolution).
   *
   * @see https://github.com/hzrd149/blossom/blob/master/buds/10.md BUD-10 Blossom URI schema
   *
   * @example
   * ```ts
   * // Fetch raw bytes; BUD-10 discovery hints ride inside the URI:
   * const blob = await window.napplet.resource.bytes('blossom:<sha256>.png?xs=cdn.hzrd149.com');
   *
   * // Fetch many URLs in one envelope:
   * const items = await window.napplet.resource.bytesMany([
   *   'https://example.com/avatar.png',
   *   'blossom:<sha256>.png?xs=cdn.hzrd149.com',
   *   'htree://example-root/path',
   * ]);
   *
   * // Get a managed object URL (revoke when done to free memory):
   * const { url, revoke } = window.napplet.resource.bytesAsObjectURL('blossom:<sha256>.png');
   * imgEl.src = url;
   * imgEl.onload = () => revoke();
   * ```
   */
  resource?: ResourceApi;
  /**
   * Native ContextVM bridge (NAP-CVM): MCP-over-Nostr access mediated by the shell.
   *
   * ContextVM transports Model Context Protocol JSON-RPC over Nostr relays using
   * public-key server addressing and encrypted relay events. The shell owns all
   * transport details -- relay routing, signing, encryption, JSON-RPC correlation,
   * MCP initialization, per-napplet policy, and optional payment prompts. Napplets
   * supply a server identity (`pubkey` + optional relay hints) and the MCP
   * operation they want; they receive MCP results, never ContextVM private keys,
   * relay credentials, or direct socket access.
   *
   * @example
   * ```ts
   * if (window.napplet.cvm) {
   *   const servers = await window.napplet.cvm.discover({ search: 'relay' });
   *   const tools = await window.napplet.cvm.listTools(servers[0]);
   *   const result = await window.napplet.cvm.callTool(servers[0], tools[0].name, {});
   * }
   * ```
   */
  cvm?: CvmApi;
  /**
   * Outbox-aware relay routing (NAP-OUTBOX): the napplet supplies Nostr filters
   * and intent; the shell discovers the correct relays (NIP-65 write/read relays,
   * fallbacks, relay intelligence), queries them, deduplicates events by id,
   * validates signatures, and streams updates. The shell owns relay discovery,
   * routing, fallback, deduplication, signing, and publish fanout policy.
   *
   * Use this instead of NAP-RELAY when relay selection is part of result
   * correctness (reading an author's notes from their write relays, publishing to
   * the user's write relays, fanning a directed event to recipient inbox relays).
   *
   * @example
   * ```ts
 * if (window.napplet.outbox) {
 *   const { events } = await window.napplet.outbox.query(
 *     [{ authors: ['ab12...'], kinds: [1], limit: 20 }],
 *     { authors: ['ab12...'], timeoutMs: 3000 },
 *   );
 * }
   * ```
   */
  outbox?: OutboxApi;
  /**
   * Shell-mediated file/blob upload (NAP-UPLOAD): the napplet hands the shell raw
   * bytes plus upload intent; the shell selects a storage server, signs the rail
   * authorization (NIP-98 for NIP-96, kind 24242 for Blossom), performs the HTTP
   * upload, and returns a stable URL plus NIP-94 integrity metadata. The shell is
   * the policy and consent boundary; napplets never receive signing keys, server
   * credentials, or direct network access.
   *
   * @example
   * ```ts
   * if (window.napplet.upload) {
   *   const result = await window.napplet.upload.upload({ data: blob, filename: 'pic.png' });
   *   if (result.status === 'complete') attach(result.url, result.nip94);
   * }
   * ```
   */
  upload?: UploadApi;
  /**
   * Archetype intent dispatch (NAP-INTENT): the runtime resolves a role to an
   * installed handler and owns target lifecycle and payload delivery.
   */
  intent?: IntentApi;
  /** Committed-location reports and runtime-owned history; requires intent. */
  navigation?: NavigationApi;
  /**
   * Runtime-mediated Bluetooth LE/GATT sessions (NAP-BLE): the napplet asks
   * the shell to select a user-approved device, operate on exposed GATT
   * attributes, and receive state/notification/close events. The shell owns
   * chooser UI, permissions, device handles, GATT lifecycle, and policy.
   */
  ble?: BleApi;
  /**
   * Runtime-mediated WebRTC sessions. The shell owns signaling transport,
   * signing/encryption, SDP, ICE, and RTCPeerConnection lifecycle.
  */
  webrtc?: WebrtcApi;
  /**
   * Shell-mediated link opening (NAP-LINK): request user-visible navigation
   * without giving the napplet direct navigation authority, opener access,
   * network access, or fetched bytes.
   *
   * @example
   * ```ts
   * if (window.napplet.link) {
   *   await window.napplet.link.open('https://example.com/post/123', { label: 'Read post' });
   * }
   * ```
  */
  link?: LinkApi;
  /**
   * Runtime-mediated event counts (NAP-COUNT): request aggregate counts for
   * NIP-01 filters without receiving matching event payloads. The runtime owns
   * relay COUNT support, indexing, caching, approximation, relay disclosure, and
   * refusal policy.
   *
   * @example
   * ```ts
   * if (window.napplet.count) {
   *   const result = await window.napplet.count.query({ kinds: [7], '#e': [eventId] });
   * }
   * ```
  */
  count?: CountApi;
  /**
   * Runtime-mediated NIP-51 list mutation (NAP-LISTS): add or remove semantic
   * items from supported lists without requiring napplets to handle raw NIP-51
   * tags, private item encryption, replaceable/addressable event preservation,
   * signing, or publishing.
   *
   * @example
   * ```ts
   * if (window.napplet.lists) {
   *   await window.napplet.lists.add({ type: 'mute-list' }, [
   *     { itemType: 'pubkey', value: 'abc123...' },
   *   ]);
   * }
   * ```
  */
  lists?: ListsApi;
  /**
   * Common social actions (NAP-COMMON): shell-mediated NIP-19 helpers, profile
   * lookup, follows, and signed social actions. The shell owns identity,
   * consent, event construction, signing, publishing, relay access, and NIP-19
   * handling.
   *
   * @example
   * ```ts
   * if (window.napplet.common) {
   *   const { pubkeys } = await window.napplet.common.follows();
   *   await window.napplet.common.react(noteId, '+');
   * }
   * ```
  */
  common?: CommonApi;
  /**
   * Runtime-mediated serial device access (NAP-SERIAL): the napplet asks the
   * shell to select and open a user-approved serial session, writes byte arrays,
   * and receives shell-pushed state/data/close events. The shell owns raw port
   * handles, streams, OS paths, permissions, read loops, and lifecycle policy.
   *
   * @example
   * ```ts
   * if (window.napplet.serial) {
   *   const { session } = await window.napplet.serial.open({ options: { baudRate: 115200 } });
   *   await window.napplet.serial.write(session.id, [112, 105, 110, 103, 10]);
   * }
   * ```
   */
  serial?: SerialApi;
  /**
   * Shell-mediated virtual filesystem access (NAP-FS): the napplet sees only
   * virtual paths, directory entries, coarse metadata, base64-encoded file
   * bytes, user-mediated picker results, and advisory change events. The runtime
   * owns host paths, mounts, backing store, policy, and authorization of every
   * operation.
   *
   * @example
   * ```ts
   * if (window.napplet.fs) {
   *   const picked = await window.napplet.fs.pickFile({ accept: [{ extension: '.md' }] });
   *   const bytes = await window.napplet.fs.read(picked.entries[0].path);
   *   await window.napplet.fs.write('/shared/copy.md', bytes.data, { mode: 'replace' });
   *   const entries = await window.napplet.fs.list('/shared');
   *   await window.napplet.fs.mkdir('/shared/projects/new', { recursive: true });
   * }
   * ```
   */
  fs?: FsApi;
  /**
   * Runtime-mediated direct messages (NAP-DM): napplets can request DM status,
   * conversations, history, send, and live delivery while the runtime owns
   * signing, encryption, relay routing, storage, key/session state, and policy.
   *
   * @example
   * ```ts
   * if (window.napplet.dm) {
   *   const { conversations } = await window.napplet.dm.conversations({ limit: 20 });
   *   const live = await window.napplet.dm.subscribe({ conversationId: conversations[0]?.id });
   *   window.napplet.dm.onMessage((message) => render(message));
   *   await window.napplet.dm.unsubscribe(live.subscriptionId);
   * }
   * ```
   */
  dm?: DmApi;
}
