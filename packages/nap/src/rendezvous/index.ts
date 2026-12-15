/**
 * Cross-shell live sessions and rendezvous. Provisional binding for the NAP-RENDEZVOUS
 * proposal (https://github.com/napplet/naps/pull/163), which is not on the NAP track yet.
 *
 * @module
 */
export * from './types.js';
export * from './shim.js';
export * from './sdk.js';

import { registerNap } from '@napplet/core';
import { DOMAIN } from './types.js';

registerNap(DOMAIN, () => { /* The runtime installs the actual handler. */ });
