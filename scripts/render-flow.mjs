// Emit a standalone expression for an existing private-port prelude.
// Build @napplet/core from a pinned checkout first. No bootstrap is included.
import { flowBindingSource, inspectFlowPayload } from '../packages/core/dist/index.js';

const target = process.argv[2];
if (target === 'binding') process.stdout.write(flowBindingSource() + '\n');
else if (target === 'payload') process.stdout.write('(' + inspectFlowPayload.toString() + ')\n');
else throw new Error('Usage: node scripts/render-flow.mjs binding|payload');
