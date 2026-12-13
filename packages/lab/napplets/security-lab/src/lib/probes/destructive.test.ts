import { describe, expect, it, vi } from 'vitest';
import { destructiveProbes, nestedHelloSource } from './destructive';

describe('nestedHelloSource', () => {
  it('embeds the token, targets the shell via parent.parent, and transfers exactly one port', () => {
    const source = nestedHelloSource('tok-123');
    expect(source).toContain('"tok-123"');
    expect(source).toContain("parent.parent.postMessage({ type: 'napplet.hello' }, '*', [channel.port2])");
    expect(source).toContain("parent.postMessage({ token: token, stage: stage, got: got, rtc: rtc }, '*')");
    expect(source).toContain('var rtc = typeof RTCPeerConnection;');
  });

  it('cannot break out of its own script element', () => {
    const source = nestedHelloSource('</script><img src=x>');
    const body = source.slice(source.indexOf('<script>') + '<script>'.length);
    // Exactly one closing tag: the real terminator at the end, never one from the token.
    expect(body.indexOf('</script>')).toBe(body.lastIndexOf('</script>'));
    expect(body.endsWith('</script></body></html>')).toBe(true);
    expect(body).toContain('<\\/script><img src=x>');
  });
});

it('does not credit the host policy when creating the navigation target fails', async () => {
  const blob = destructiveProbes.find((probe) => probe.id === 'frame.lock.blob');
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    throw new Error('Blob URLs unavailable');
  });
  try {
    expect(await blob?.run()).toMatchObject({ status: 'warning', evidence: expect.stringContaining('Blob URLs unavailable') });
  } finally {
    create.mockRestore();
  }
});
