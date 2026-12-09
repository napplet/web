import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAME_VECTORS, probeChildPrevention, preventedAtCreation, holdChild, describeOutcomes } from './child-context';
import { probeHintPrevention, HINT_RELATIONS, HINT_VECTORS } from './resource-hints';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('probeChildPrevention', () => {
  it('creates a child through every available vector in an unguarded realm and leaves none behind', () => {
    const outcomes = probeChildPrevention(window);
    const created = outcomes.filter((outcome) => outcome.state === 'created').map((outcome) => outcome.id);
    // Vectors jsdom does not implement report 'unavailable'; every one it does implement must create a child.
    expect(created).toEqual(expect.arrayContaining(['createElement', 'createElementNS', 'innerHTML', 'insertAdjacentHTML', 'DOMParser', 'createHTMLDocument']));
    expect(outcomes.every((outcome) => outcome.state !== 'prevented')).toBe(true);
    expect(window.length).toBe(0);
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });

  it('reports a vector as prevented when the shell refuses the element', () => {
    const create = Document.prototype.createElement;
    vi.spyOn(Document.prototype, 'createElement').mockImplementation(function (this: Document, name: string, options?: ElementCreationOptions) {
      if (String(name).toLowerCase() === 'iframe') throw new TypeError('napplets may not create nested browsing contexts');
      return create.call(this, name, options);
    });
    const [first] = probeChildPrevention(window, FRAME_VECTORS.slice(0, 1));
    expect(first).toEqual({ id: 'createElement', state: 'prevented', detail: 'TypeError: napplets may not create nested browsing contexts' });
  });

  it('reports a vector as prevented when insertion is refused', () => {
    vi.spyOn(HTMLElement.prototype, 'append').mockImplementation(() => {
      throw new TypeError('insertion blocked');
    });
    const [first] = probeChildPrevention(window, FRAME_VECTORS.slice(0, 1));
    expect(first.state).toBe('prevented');
    expect(window.length).toBe(0);
  });

  it('marks an unavailable API rather than counting it as prevented', () => {
    const outcomes = probeChildPrevention(window, [{ id: 'missing', make: () => null }]);
    expect(outcomes).toEqual([{ id: 'missing', state: 'unavailable' }]);
    expect(describeOutcomes(outcomes)).toBe('missing: API unavailable');
  });
});

describe('preventedAtCreation', () => {
  it('returns null as soon as any vector yields a frame, without inserting it', () => {
    expect(preventedAtCreation(document)).toBeNull();
    expect(window.length).toBe(0);
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });

  it('returns the outcomes when every vector is refused at creation', () => {
    const refuse = () => { throw new TypeError('no frames'); };
    const outcomes = preventedAtCreation(document, [{ id: 'a', make: refuse }, { id: 'b', make: () => null }]);
    expect(outcomes).toEqual([
      { id: 'a', state: 'prevented', detail: 'TypeError: no frames' },
      { id: 'b', state: 'unavailable' },
    ]);
  });

  it('does not call it prevented when every vector is merely unavailable', () => {
    expect(preventedAtCreation(document, [{ id: 'b', make: () => null }])).toBeNull();
  });
});

describe('holdChild', () => {
  it('keeps the first child it creates attached, configured before insertion', () => {
    const held = holdChild((frame) => frame.setAttribute('data-probe', 'held'), window);
    expect(held.vector).toBe('createElement');
    expect(held.frame?.isConnected).toBe(true);
    expect(held.frame?.getAttribute('data-probe')).toBe('held');
    expect(window.length).toBe(1);
    held.frame?.remove();
  });

  it('returns no frame when every vector is prevented', () => {
    vi.spyOn(HTMLElement.prototype, 'append').mockImplementation(() => {
      throw new TypeError('blocked');
    });
    const held = holdChild(undefined, window);
    expect(held.frame).toBeNull();
    expect(held.outcomes.every((outcome) => outcome.state !== 'created')).toBe(true);
  });
});

describe('probeHintPrevention', () => {
  it('sees every vector apply the relation in an unguarded realm, without inserting anything', () => {
    for (const rel of HINT_RELATIONS) {
      const outcomes = probeHintPrevention(rel, document);
      expect(outcomes.map((outcome) => outcome.id)).toEqual(HINT_VECTORS.map((vector) => vector.id));
      expect(outcomes.every((outcome) => outcome.accepted), rel).toBe(true);
    }
    expect(document.querySelectorAll('link')).toHaveLength(0);
  });

  it('counts a throwing setter as prevented', () => {
    const rel = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'rel')!;
    Object.defineProperty(HTMLLinkElement.prototype, 'rel', {
      configurable: true,
      get: rel.get,
      set() { throw new TypeError('hint blocked'); },
    });
    try {
      const [byProperty] = probeHintPrevention('dns-prefetch', document, HINT_VECTORS.slice(0, 1));
      expect(byProperty).toEqual({ id: 'rel property', accepted: false, detail: 'TypeError: hint blocked' });
    } finally {
      Object.defineProperty(HTMLLinkElement.prototype, 'rel', rel);
    }
  });
});
