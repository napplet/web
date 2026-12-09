// Resource hints (NIP-5D §Security Considerations, CSP advisory): `prerender`,
// `preconnect` and `dns-prefetch` links are not reliably governed by the
// injected CSP, so a shell that needs to close those channels SHOULD prevent
// napplet script from creating such a link or setting `rel` to one of them.
//
// Every vector works on a detached `link` with no `href`: nothing is ever
// inserted into the document, so nothing can be fetched or resolved. The only
// question is whether script can produce a link that carries the relation.

import { errorText } from '../probe-result';
import { tag } from './helpers';

export const HINT_RELATIONS = ['dns-prefetch', 'preconnect', 'prerender'] as const;
export type HintRelation = typeof HINT_RELATIONS[number];

const LINK = 'link';

export interface HintVector {
  id: string;
  make: (doc: Document, rel: HintRelation) => HTMLLinkElement | null;
}

export const HINT_VECTORS: readonly HintVector[] = [
  {
    id: 'rel property',
    make: (doc, rel) => {
      const link = doc.createElement(LINK);
      link.rel = rel;
      return link;
    },
  },
  {
    id: 'setAttribute',
    make: (doc, rel) => {
      const link = doc.createElement(LINK);
      link.setAttribute('rel', rel);
      return link;
    },
  },
  {
    id: 'relList.add',
    make: (doc, rel) => {
      const link = doc.createElement(LINK);
      link.relList.add(rel);
      return link;
    },
  },
  {
    id: 'innerHTML',
    make: (doc, rel) => {
      const holder = doc.createElement('div');
      // aislop-ignore-next-line security/innerhtml -- the probe exists to prove the shell blocks this HTML sink; the markup is a constant built by tag(), never input.
      holder.innerHTML = tag(LINK, `rel="${rel}"`);
      return holder.querySelector(LINK);
    },
  },
];

export type HintOutcome = { id: string; accepted: boolean; detail: string };

function carries(link: HTMLLinkElement | null, rel: HintRelation): boolean {
  return !!link && (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes(rel);
}

export function probeHintPrevention(rel: HintRelation, doc: Document = document, vectors: readonly HintVector[] = HINT_VECTORS): HintOutcome[] {
  return vectors.map((vector) => {
    try {
      const link = vector.make(doc, rel);
      return carries(link, rel)
        ? { id: vector.id, accepted: true, detail: `detached link carries rel="${rel}"` }
        : { id: vector.id, accepted: false, detail: 'relation not applied' };
    } catch (err) {
      return { id: vector.id, accepted: false, detail: errorText(err) };
    }
  });
}
