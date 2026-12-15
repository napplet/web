/**
 * @napplet/sdk -- Value re-exports from `@napplet/core` and `@napplet/nap/*`:
 * protocol constants, shim installers, and domain helper functions.
 *
 * @packageDocumentation
 */

export { NAP_DOMAINS } from '@napplet/core';

export { DOMAIN as RELAY_DOMAIN } from '@napplet/nap/relay';
export { DOMAIN as IDENTITY_DOMAIN } from '@napplet/nap/identity';
export { DOMAIN as STORAGE_DOMAIN } from '@napplet/nap/storage';
export { DOMAIN as INC_DOMAIN } from '@napplet/nap/inc';
/**
 * @deprecated Use {@link INC_DOMAIN}. This compatibility export resolves to
 * the canonical `inc` domain string.
 */
export { DOMAIN as IFC_DOMAIN } from '@napplet/nap/ifc';
export { DOMAIN as THEME_DOMAIN } from '@napplet/nap/theme';
export { DOMAIN as KEYS_DOMAIN } from '@napplet/nap/keys';
export { DOMAIN as MEDIA_DOMAIN } from '@napplet/nap/media';
export { DOMAIN as NOTIFY_DOMAIN } from '@napplet/nap/notify';
export { DOMAIN as CONFIG_DOMAIN } from '@napplet/nap/config';
export { DOMAIN as RESOURCE_DOMAIN } from '@napplet/nap/resource';
export { DOMAIN as CVM_DOMAIN } from '@napplet/nap/cvm';
export { DOMAIN as OUTBOX_DOMAIN } from '@napplet/nap/outbox';
export { DOMAIN as UPLOAD_DOMAIN } from '@napplet/nap/upload';
export { DOMAIN as INTENT_DOMAIN } from '@napplet/nap/intent';
export { DOMAIN as BLE_DOMAIN } from '@napplet/nap/ble';
export { DOMAIN as WEBRTC_DOMAIN } from '@napplet/nap/webrtc';
export { DOMAIN as LINK_DOMAIN } from '@napplet/nap/link';
export { DOMAIN as COUNT_DOMAIN } from '@napplet/nap/count';
export { DOMAIN as LISTS_DOMAIN } from '@napplet/nap/lists';
export { DOMAIN as COMMON_DOMAIN } from '@napplet/nap/common';
export { DOMAIN as SERIAL_DOMAIN } from '@napplet/nap/serial';
export { DOMAIN as FS_DOMAIN } from '@napplet/nap/fs';
export { DOMAIN as DM_DOMAIN } from '@napplet/nap/dm';

export { installRelayShim } from '@napplet/nap/relay';
export { installIdentityShim } from '@napplet/nap/identity';
export { installThemeShim } from '@napplet/nap/theme';
export { installStorageShim } from '@napplet/nap/storage';
export { installIncShim } from '@napplet/nap/inc';
/**
 * @deprecated Use {@link installIncShim}.
 */
export { installIfcShim } from '@napplet/nap/ifc';
export { installKeysShim } from '@napplet/nap/keys';
export { installMediaShim } from '@napplet/nap/media';
export { installNotifyShim } from '@napplet/nap/notify';
export { installConfigShim } from '@napplet/nap/config';
export { installResourceShim } from '@napplet/nap/resource';
export { installCvmShim } from '@napplet/nap/cvm';
export { installOutboxShim } from '@napplet/nap/outbox';
export { installUploadShim } from '@napplet/nap/upload';
export { installIntentShim } from '@napplet/nap/intent';
export { installBleShim } from '@napplet/nap/ble';
export { installWebrtcShim } from '@napplet/nap/webrtc';
export { installLinkShim } from '@napplet/nap/link';
export { installCountShim } from '@napplet/nap/count';
export { installListsShim } from '@napplet/nap/lists';
export { installCommonShim } from '@napplet/nap/common';
export { installSerialShim } from '@napplet/nap/serial';
export { installFsShim } from '@napplet/nap/fs';
export { installDmShim } from '@napplet/nap/dm';

export { relaySubscribe, relayPublish, relayPublishEncrypted, relayQuery } from '@napplet/nap/relay';
export {
  identityGetPublicKey,
  identityOnChanged,
  identityGetRelays,
  identityGetProfile,
  identityGetFollows,
  identityGetList,
  identityGetZaps,
  identityGetMutes,
  identityGetBlocked,
  identityGetBadges,
} from '@napplet/nap/identity';
export { themeGet, themeOnChanged } from '@napplet/nap/theme';
export {
  storageGetItem,
  storageSetItem,
  storageRemoveItem,
  storageKeys,
  storageInstanceGetItem,
  storageInstanceSetItem,
  storageInstanceRemoveItem,
  storageInstanceKeys,
} from '@napplet/nap/storage';
export { incEmit, incOn } from '@napplet/nap/inc';
/**
 * @deprecated Use {@link incEmit} and {@link incOn}.
 */
export { ifcEmit, ifcOn } from '@napplet/nap/ifc';
export { keysRegisterAction, keysUnregisterAction, keysOnAction, keysRegister } from '@napplet/nap/keys';
export { mediaCreateSession, mediaUpdateSession, mediaDestroySession, mediaReportState, mediaReportCapabilities, mediaSendCommand, mediaOnCommand, mediaOnState, mediaOnCapabilities, mediaOnControls, mediaOnEnded } from '@napplet/nap/media';
export { notifySend, notifyDismiss, notifyBadge, notifyRegisterChannel, notifyRequestPermission, notifyOnAction, notifyOnClicked, notifyOnDismissed, notifyOnControls } from '@napplet/nap/notify';
export {
  resourceInfo,
  resourceBytes,
  resourceBytesMany,
  resourceBytesAsObjectURL,
} from '@napplet/nap/resource';
export {
  cvmDiscover,
  cvmRequest,
  cvmListTools,
  cvmCallTool,
  cvmListResources,
  cvmReadResource,
  cvmClose,
  cvmOnEvent,
  cvmRegistryList,
  cvmRegistryHas,
  cvmRegistryDescribe,
  cvmRegistryCall,
} from '@napplet/nap/cvm';
export {
  outboxGetEvent,
  outboxQuery,
  outboxSubscribe,
  outboxPublish,
  outboxResolveRelays,
} from '@napplet/nap/outbox';
export {
  uploadInfo,
  uploadFile,
  uploadStatus,
  uploadOnStatus,
} from '@napplet/nap/upload';
export {
  intentInvoke,
  intentOpen,
  intentAvailable,
  intentHandlers,
  intentOnChanged,
  intentOnDelivery,
} from '@napplet/nap/intent';
export {
  bleOpen,
  bleServices,
  bleRead,
  bleWrite,
  bleSubscribe,
  bleUnsubscribe,
  bleClose,
  bleOnEvent,
} from '@napplet/nap/ble';
export { linkOpen } from '@napplet/nap/link';
export { countQuery } from '@napplet/nap/count';
export {
  listsSupported,
  listsAdd,
  listsRemove,
} from '@napplet/nap/lists';
export {
  commonEncodeNip19,
  commonDecodeNip19,
  commonGetProfile,
  commonFollows,
  commonFollow,
  commonUnfollow,
  commonReact,
  commonReport,
} from '@napplet/nap/common';
export {
  webrtcOpen,
  webrtcSend,
  webrtcSendBytes,
  webrtcClose,
  webrtcOnEvent,
} from '@napplet/nap/webrtc';
export {
  serialOpen,
  serialWrite,
  serialClose,
  serialOnEvent,
} from '@napplet/nap/serial';

export {
  fsInfo,
  fsPickFile,
  fsPickFiles,
  fsPickDirectory,
  fsPickSaveFile,
  fsStat,
  fsList,
  fsRead,
  fsWrite,
  fsMkdir,
  fsRemove,
  fsMove,
  fsWatch,
  fsUnwatch,
  fsOnChanged,
} from '@napplet/nap/fs';
export {
  dmStatus,
  dmConversations,
  dmMessages,
  dmSend,
  dmSubscribe,
  dmUnsubscribe,
  dmOnMessage,
} from '@napplet/nap/dm';

export { shellReady, shellSupports, shellOnReady, installShellShim, DOMAIN as SHELL_DOMAIN } from '@napplet/nap/shell';

export { DOMAIN as GAMEPAD_DOMAIN, installGamepadShim, gamepadGetGamepads, gamepadAvailable, gamepadFocused, gamepadOnChange } from '@napplet/nap/gamepad';
export { DOMAIN as NAVIGATION_DOMAIN, installNavigationShim, navigationReport, navigationGet } from '@napplet/nap/navigation';

export {
  DOMAIN as TORRENT_DOMAIN,
  installTorrentShim,
  torrentCapabilities,
  torrentPickFiles,
  torrentAdd,
  torrentStatus,
  torrentJobs,
  torrentFiles,
  torrentSelectFiles,
  torrentPause,
  torrentResume,
  torrentRemove,
  torrentMetadata,
  torrentRead,
  torrentExportMetainfo,
  torrentSaveFile,
  torrentOpenFile,
  torrentCancel,
  torrentUpdate,
  torrentOnState,
  torrentOnProgress,
  torrentOnError,
} from '@napplet/nap/torrent';

export {
  DOMAIN as LLM_DOMAIN,
  LLM_ERROR_CODES,
  installLlmShim,
  isLlmFailure,
  llmSelect,
  llmDescribe,
  llmGenerate,
  llmCancel,
  llmText,
  llmToolCalls,
} from '@napplet/nap/llm';
export { DOMAIN as BLOSSOM_DOMAIN, installBlossomShim } from '@napplet/nap/blossom';
export {
  blossomCheck,
  blossomGet,
  blossomCheckUpload,
  blossomUpload,
  blossomMirror,
  blossomCheckMedia,
  blossomMedia,
  blossomList,
  blossomDelete,
  blossomServers,
  blossomAddServer,
  blossomRemoveServer,
  blossomReorderServers,
  blossomParseUri,
  blossomFormatUri,
} from '@napplet/nap/blossom/sdk';
export { DOMAIN as CATALOG_DOMAIN, installCatalogShim, catalogGet } from '@napplet/nap/catalog';

export {
  DOMAIN as SOULSEEK_DOMAIN,
  SOULSEEK_ERROR_CODES,
  installSoulseekShim,
  isSoulseekFailure,
  soulseekInfo,
  soulseekSearch,
  soulseekBrowse,
  soulseekResults,
  soulseekStop,
  soulseekDownload,
  soulseekTransfers,
  soulseekStatus,
  soulseekPause,
  soulseekResume,
  soulseekCancel,
  soulseekRead,
  soulseekSave,
  soulseekRelease,
} from '@napplet/nap/soulseek';

export {
  DOMAIN as RENDEZVOUS_DOMAIN,
  RENDEZVOUS_FAILURE_REASONS,
  RendezvousError,
  installRendezvousShim,
  isRendezvousFailure,
  rendezvousInfo,
  rendezvousHost,
  rendezvousUpdate,
  rendezvousList,
  rendezvousJoin,
  rendezvousInvite,
  rendezvousAdmit,
  rendezvousSend,
  rendezvousSendBytes,
  rendezvousClose,
  rendezvousOnEvent,
} from '@napplet/nap/rendezvous';
