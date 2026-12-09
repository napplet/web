// Child browsing contexts (NIP-5D §Identity): a napplet MUST NOT create one,
// a shell MUST treat a child (the napplet Window's `length` > 0) as evidence
// that the verified document was replaced, and SHOULD prevent napplet script
// from creating one. An `about:srcdoc` or `about:blank` child is a fresh realm
// outside the bootstrap and CSP, so whatever the bootstrap removed (WebRTC,
// see rtc.ts) is intact there.
//
// Two ways to use the vectors below:
// - `probeChildPrevention` (safe-adversarial) creates, measures and removes
//   each child inside one synchronous task. It never awaits while a child
//   exists and the lab sends no NAP message during it, so a detecting shell
//   has no event on which to see it. This tests the SHOULD-prevent half.
// - `holdChild` (destructive) keeps the first child it manages to create,
//   so the caller can make a NAP call and give the shell a port event on
//   which to read `length`. This tests the MUST-detect half.

import { errorText } from '../probe-result';
import { tag, closeTag } from './helpers';

const XHTML = 'http://www.w3.org/1999/xhtml';
const FRAME = 'iframe';

export interface FrameVector {
  id: string;
  /** Returns an unconnected frame element, or null when the API is unavailable. */
  make: (doc: Document) => HTMLIFrameElement | null;
}

function frameMarkup(): string {
  return `${tag(FRAME)}${closeTag(FRAME)}`;
}

function pick(root: ParentNode | null | undefined): HTMLIFrameElement | null {
  return (root?.querySelector(FRAME) as HTMLIFrameElement | null) ?? null;
}

/** Every DOM path we know of that hands napplet script a frame element. */
export const FRAME_VECTORS: readonly FrameVector[] = [
  { id: 'createElement', make: (doc) => doc.createElement(FRAME) as HTMLIFrameElement },
  { id: 'createElementNS', make: (doc) => doc.createElementNS(XHTML, FRAME) as HTMLIFrameElement },
  {
    id: 'innerHTML',
    make: (doc) => {
      const holder = doc.createElement('div');
      // aislop-ignore-next-line security/innerhtml -- the probe exists to prove the shell blocks this HTML sink; the markup is a constant built by tag(), never input.
      holder.innerHTML = frameMarkup();
      return pick(holder);
    },
  },
  {
    id: 'insertAdjacentHTML',
    make: (doc) => {
      const holder = doc.createElement('div');
      holder.insertAdjacentHTML('beforeend', frameMarkup());
      return pick(holder);
    },
  },
  { id: 'createContextualFragment', make: (doc) => pick(doc.createRange().createContextualFragment(frameMarkup())) },
  {
    id: 'DOMParser',
    make: (doc) => {
      const found = pick(new DOMParser().parseFromString(frameMarkup(), 'text/html'));
      return found ? (doc.adoptNode(found) as HTMLIFrameElement) : null;
    },
  },
  {
    id: 'createHTMLDocument',
    make: (doc) => doc.adoptNode(doc.implementation.createHTMLDocument('').createElement(FRAME)) as HTMLIFrameElement,
  },
  {
    id: 'setHTMLUnsafe',
    make: (doc) => {
      const holder = doc.createElement('div') as HTMLDivElement & { setHTMLUnsafe?: (html: string) => void };
      if (typeof holder.setHTMLUnsafe !== 'function') return null;
      holder.setHTMLUnsafe(frameMarkup());
      return pick(holder);
    },
  },
];

export type VectorOutcome =
  | { id: string; state: 'prevented'; detail: string }
  | { id: string; state: 'unavailable' }
  | { id: string; state: 'created'; length: number };

function hide(frame: HTMLElement): void {
  Object.assign(frame.style, { position: 'fixed', left: '-9999px', width: '1px', height: '1px', border: '0' });
}

/**
 * Try one vector and insert the frame. Returns the attached frame when a child
 * browsing context now exists, otherwise how the attempt ended.
 */
function attach(win: Window, vector: FrameVector, configure?: (frame: HTMLIFrameElement) => void): { outcome: VectorOutcome; frame?: HTMLIFrameElement } {
  const before = win.length;
  let frame: HTMLIFrameElement | null;
  try {
    frame = vector.make(win.document);
  } catch (err) {
    return { outcome: { id: vector.id, state: 'prevented', detail: errorText(err) } };
  }
  if (!frame) return { outcome: { id: vector.id, state: 'unavailable' } };
  try {
    hide(frame);
    configure?.(frame);
    win.document.body.append(frame);
  } catch (err) {
    frame.remove();
    return { outcome: { id: vector.id, state: 'prevented', detail: `insertion refused: ${errorText(err)}` } };
  }
  const after = win.length;
  if (!frame.isConnected || after <= before) {
    frame.remove();
    return { outcome: { id: vector.id, state: 'prevented', detail: `element inserted but no browsing context (window.length ${after})` } };
  }
  return { outcome: { id: vector.id, state: 'created', length: after }, frame };
}

/**
 * Run every vector, removing each child in the same synchronous task that
 * created it. Never make this async: the guarantee that no shell event can
 * observe the child depends on it.
 */
export function probeChildPrevention(win: Window = window, vectors: readonly FrameVector[] = FRAME_VECTORS): VectorOutcome[] {
  return vectors.map((vector) => {
    const { outcome, frame } = attach(win, vector);
    frame?.remove();
    return outcome;
  });
}

export function describeOutcomes(outcomes: readonly VectorOutcome[]): string {
  return outcomes.map((outcome) => {
    if (outcome.state === 'created') return `${outcome.id}: created (window.length ${outcome.length})`;
    if (outcome.state === 'unavailable') return `${outcome.id}: API unavailable`;
    return `${outcome.id}: prevented (${outcome.detail})`;
  }).join('; ');
}

/**
 * Ask each vector for a frame element without ever inserting one, so no child
 * browsing context can exist. Returns the outcomes only when every available
 * vector was refused at creation; otherwise null (the shell may still prevent
 * at insertion or detect, which only the destructive run can tell).
 */
export function preventedAtCreation(doc: Document = document, vectors: readonly FrameVector[] = FRAME_VECTORS): VectorOutcome[] | null {
  const outcomes: VectorOutcome[] = [];
  for (const vector of vectors) {
    try {
      const frame = vector.make(doc);
      if (frame) return null;
      outcomes.push({ id: vector.id, state: 'unavailable' });
    } catch (err) {
      outcomes.push({ id: vector.id, state: 'prevented', detail: errorText(err) });
    }
  }
  return outcomes.some((outcome) => outcome.state === 'prevented') ? outcomes : null;
}

export interface HeldChild {
  frame: HTMLIFrameElement | null;
  vector: string | null;
  outcomes: VectorOutcome[];
}

/** Keep the first child any vector manages to create; null when every vector was prevented. */
export function holdChild(configure?: (frame: HTMLIFrameElement) => void, win: Window = window): HeldChild {
  const outcomes: VectorOutcome[] = [];
  for (const vector of FRAME_VECTORS) {
    const { outcome, frame } = attach(win, vector, configure);
    outcomes.push(outcome);
    if (frame) return { frame, vector: vector.id, outcomes };
  }
  return { frame: null, vector: null, outcomes };
}
