/** NAP-FLOW runtime integration. Expose only the returned FlowApi to guest code. @module */
export { createFlow, flowBindingSource, inspectFlowPayload } from '@napplet/core';
export { installFlowShim } from '../boundary.js';
