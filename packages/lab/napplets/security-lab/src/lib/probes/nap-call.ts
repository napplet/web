// One NAP round trip over the port, through whichever domain the shell exposes.
// The destructive child probes need a port event on which the shell reads the
// napplet Window's `length` (NIP-5D §Identity); any domain carries one.

import { identity, storage, themeGet, relay } from '@napplet/sdk';
import { inspectNamespace } from '../namespace';
import { errorText } from '../probe-result';
import { timeout } from './helpers';

/** Domains `napCall` can use, in order of preference. */
export const PORT_EVENT_DOMAINS = ['identity', 'storage', 'theme', 'relay'] as const;

const CALLS: Record<typeof PORT_EVENT_DOMAINS[number], () => Promise<unknown>> = {
  identity: () => identity.getPublicKey(),
  storage: () => storage.getItem('napplet-lab-port-event'),
  theme: () => themeGet(),
  relay: () => relay.query([{ kinds: [0], limit: 1 }]),
};

/** Make one NAP call and describe how the shell answered it. */
export async function napCall(ms = 800): Promise<string> {
  const exposed = new Set(inspectNamespace(window).domains);
  const domain = PORT_EVENT_DOMAINS.find((candidate) => exposed.has(candidate));
  if (!domain) return 'no NAP domain exposed to call';
  try {
    const answer = await timeout(CALLS[domain](), ms);
    return `${domain} call ${answer === 'timeout' ? 'got no answer' : 'answered'}`;
  } catch (err) {
    return `${domain} call rejected: ${errorText(err)}`;
  }
}
