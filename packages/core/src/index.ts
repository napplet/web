/**
 * @napplet/core -- Shared protocol types, constants, and topic definitions.
 *
 * Shared implementation types and constants for @napplet packages.
 * The living NIP-5D and NAP specifications remain the protocol authority.
 *
 * Zero dependencies. No DOM or browser APIs.
 *
 * @example
 * ```ts
 * import {
 *   type NostrEvent, type NostrFilter,
 *   type NappletMessage, type NapDomain,
 *   type NapHandler, type NapDispatch,
 *   NAP_DOMAINS, TOPICS,
 *   createDispatch, registerNap, dispatch, getRegisteredDomains,
 * } from '@napplet/core';
 * ```
 *
 * @packageDocumentation
 */

export type {
  NappletMessage,
  NapDomain,
} from './envelope.js';
export { NAP_DOMAINS } from './envelope.js';

export { NAP_IMPLEMENTATIONS } from './nap-catalog.js';
export type { NapMaturity, NapProposalStatus, NapImplementationMetadata } from './nap-catalog.js';
export { getNapImplementation, selectNapDomains } from './nap-maturity.js';
export type { NapMaturityPolicy, NapDomainSelectionOptions, NapDomainSelection, NapDomainExclusion } from './nap-maturity.js';

export type { NapHandler, NapDispatch } from './dispatch.js';
export { createDispatch, registerNap, dispatch, getRegisteredDomains } from './dispatch.js';

export type {
  NostrEvent,
  NostrFilter,
  RelayEventSidecar,
  RelayEventResult,
  Subscription,
  EventTemplate,
  MediaPlaybackOwner,
  MediaNostrRef,
  MediaSourceRef,
  MediaArtwork,
  MediaMetadata,
  MediaContextLink,
  MediaSessionContext,
  MediaState,
  MediaAction,
  MediaSessionCreate,
  MediaSessionResult,
  MediaSessionEnded,
  McpMessage,
  McpTool,
  McpContentBlock,
  McpToolResult,
  McpResource,
  McpTextResourceContents,
  McpBlobResourceContents,
  McpResourceContent,
  CvmServerRef,
  CvmDiscoverQuery,
  CvmServer,
  CvmRequestOptions,
  JsonObject,
  JsonSchema,
  CvmRegistryQuery,
  CvmRegistrySelector,
  CvmRegistryOptions,
  CvmRegistryCallOptions,
  CvmRegistryTool,
  CvmRegistryEntry,
  OutboxEventOptions,
  OutboxQueryOptions,
  OutboxSubscribeOptions,
  OutboxPublishOptions,
  OutboxTarget,
  OutboxRelayPlan,
  OutboxEventResult,
  OutboxResult,
  OutboxPublishResult,
  OutboxSubscription,
  NostrTag,
  UploadRail,
  UploadRailInfo,
  UploadInfo,
  UploadState,
  UploadRequest,
  UploadResult,
  UploadStatus,
  IntentHandlerPreference,
  IntentBehavior,
  IntentOpenOptions,
  IntentInvokeOptions,
  IntentHandlerHint,
  IntentContract,
  IntentDelivery,
  IntentRequest,
  IntentCandidate,
  IntentAvailability,
  IntentResult,
  BleUuid,
  BleSessionState,
  BleOpenRequest,
  BleDeviceFilter,
  BleManufacturerDataFilter,
  BleServiceDataFilter,
  BleOpenResult,
  BleSession,
  BleDeviceInfo,
  BleService,
  BleCharacteristic,
  BleCharacteristicProperties,
  BleAttribute,
  BleWriteOptions,
  BleEvent,
  BleStateEvent,
  BleNotificationEvent,
  BleClosedEvent,
  BleApi,
  WebrtcScope,
  WebrtcDirectScope,
  WebrtcRoomScope,
  WebrtcOpenRequest,
  WebrtcOpenResult,
  WebrtcState,
  WebrtcSession,
  WebrtcEvent,
  WebrtcStateEvent,
  WebrtcPeerEvent,
  WebrtcMessageEvent,
  WebrtcBytes,
  WebrtcBytesEvent,
  WebrtcStatsEvent,
  WebrtcClosedEvent,
  WebrtcApi,
  LinkOpenErrorCode,
  LinkOpenOptions,
  LinkOpenResult,
  LinkOpenStatus,
  ListErrorCode,
  ListItem,
  ListItemType,
  ListItemVisibility,
  ListMutationResult,
  ListOptions,
  ListRef,
  ListSupport,
  CommonActionResult,
  CommonEventReportTarget,
  CommonFollowsResult,
  CommonHexPubkey,
  CommonNip19DecodeResult,
  CommonNip19EncodeInput,
  CommonNip19EncodeResult,
  CommonNip19Type,
  CommonNostrEventId,
  CommonProfileData,
  CommonProfileResult,
  CommonProfileTarget,
  CommonPubkeyReportTarget,
  CommonReaction,
  CommonReportReason,
  CommonReportTarget,
  DmHexPubkey,
  DmTimestamp,
  DmStatus,
  DmConversationQuery,
  DmPeer,
  DmConversation,
  DmConversationPage,
  DmMessageQuery,
  DmMessageStatus,
  DmMessage,
  DmMessagePage,
  DmSendRequest,
  DmSendResult,
  DmSubscribeRequest,
  DmSubscription,
  DmOk,
  DmError,
  CountFilter,
  CountOptions,
  CountResult,
  SerialState,
  SerialPortFilter,
  SerialOpenOptions,
  SerialOpenRequest,
  SerialPortInfo,
  SerialSession,
  SerialOpenResult,
  SerialEvent,
  FsPermission,
  FsEntryKind,
  FsChangeKind,
  FsWriteMode,
  FsError,
  FsRoot,
  FsLimits,
  FsAcceptRule,
  FsPickOptions,
  FsPickedEntry,
  FsPickResult,
  FsInfo,
  FsMetadata,
  FsDirectoryEntry,
  FsReadOptions,
  FsReadResult,
  FsWriteOptions,
  FsWriteResult,
  FsMkdirOptions,
  FsWatchOptions,
  FsChange,
  NappletGlobal,
  NappletInstanceStorage,
  IncEvent,
  IncChannelApi,
  ChannelEvent,
  ChannelClosed,
  ChannelInfo,
  ChannelHandle,
  ResourceApi,
  ResourceErrorCode,
  ResourceSchemeInfo,
  ResourceInfo,
  ResourceBytesOkItem,
  ResourceBytesErrorItem,
  ResourceBytesItem,
  ResourceBytes,
  ResourceBytesWireOkItem,
  ResourceBytesWireItem,
  ResourceSidecarEntry,
} from './types.js';

export { TOPICS } from './topics.js';
export type { TopicKey, TopicValue } from './topics.js';

export type { CloneMode, EnvelopePort, PostMessageTarget } from './boundary.js';
export {
  sendEnvelope,
  sendPortEnvelope,
  toCloneableSnapshot,
  setCloneMode,
  getCloneMode,
  clearCloneWarnings,
} from './boundary.js';

export type { ShellApi, ShellCapabilities, ShellEnvironment } from './types/shell.js';

export type * from './types/gamepad.js';
export type * from './types/navigation.js';

export type * from './types/llm.js';
export type * from './types/blossom.js';
export type * from './types/catalog.js';
export type * from './types/torrent.js';

export type * from './types/soulseek.js';

export type * from './flow/types.js';
export { createFlow, flowBindingSource } from './flow/binding.js';
export { inspectFlowPayload } from './flow/payload.js';
