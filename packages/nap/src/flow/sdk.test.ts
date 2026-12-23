import { afterEach, expect, it, vi } from 'vitest';
import { dispatch } from '@napplet/core';
import { DOMAIN, flowOnOpened, type FlowNapMessage } from './index.js';

afterEach(() => { vi.unstubAllGlobals(); });

it('resolves the optional FLOW domain for each registration', () => {
  const receive = vi.fn();
  const off = vi.fn();
  const onOpened = vi.fn(() => off);
  vi.stubGlobal('window', {});
  expect(() => flowOnOpened(receive)).toThrow('window.napplet.flow');
  vi.stubGlobal('window', { napplet: { flow: { onOpened } } });
  expect(flowOnOpened(receive)).toBe(off);
  expect(onOpened).toHaveBeenCalledExactlyOnceWith(receive);
  const failed: FlowNapMessage = { type: 'flow.pull.result', flowId: 'v', id: 'c', error: 'frame unavailable' };
  expect(failed.type).toBe(DOMAIN + '.pull.result');
  expect(dispatch(failed)).toBe(true);
});
