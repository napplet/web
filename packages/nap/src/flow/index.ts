/** Offline processing on a shared clock, https://github.com/napplet/naps/pull/170. @module */
export * from './types.js';
export * from './shim.js';
export * from './sdk.js';

import { registerNap } from '@napplet/core';
import { DOMAIN } from './types.js';

registerNap(DOMAIN, () => { /* The private runtime boundary dispatches authenticated deliveries. */ });
