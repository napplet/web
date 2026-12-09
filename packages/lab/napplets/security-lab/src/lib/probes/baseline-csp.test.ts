import { afterEach, describe, expect, it } from 'vitest';
import { cspProbes } from './baseline-csp';
import { expectElementBlocked } from './helpers';

const probe = (id: string) => {
  const found = cspProbes.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`missing probe ${id}`);
  return found;
};

function cspMeta(): HTMLMetaElement {
  const meta = document.createElement('meta');
  meta.setAttribute('http-equiv', 'Content-Security-Policy');
  meta.setAttribute('content', "default-src 'none'");
  return meta;
}

afterEach(() => {
  document.head.replaceChildren();
});

describe('CSP meta MUSTs', () => {
  it('fails when no CSP meta was injected', async () => {
    expect((await probe('csp.meta.present').run()).status).toBe('fail');
    expect((await probe('csp.meta.first').run()).status).toBe('fail');
  });

  it('fails when the CSP meta is not the first element in head', async () => {
    const charset = document.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    document.head.append(charset, cspMeta());
    expect((await probe('csp.meta.present').run()).status).toBe('pass');
    const first = await probe('csp.meta.first').run();
    expect(first.status).toBe('fail');
    expect(first.observed).toBe('Not first');
  });

  it('passes when the CSP meta leads head', async () => {
    document.head.append(cspMeta());
    expect((await probe('csp.meta.first').run()).status).toBe('pass');
  });
});

describe('expectElementBlocked', () => {
  it('treats a shell refusing to create the element as prevention', async () => {
    const result = await expectElementBlocked(() => {
      throw new TypeError('napplets may not create nested browsing contexts');
    });
    expect(result).toMatchObject({ status: 'pass', observed: 'Prevented' });
    expect(result.evidence).toContain('element creation refused');
  });
});
