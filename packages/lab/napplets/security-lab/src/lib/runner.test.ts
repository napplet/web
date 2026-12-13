import { describe, expect, it } from 'vitest';
import { pass, fail } from './probe-result';
import type { ProbeDefinition } from './probes/types';
import {
  createRows,
  isRunAllEligible,
  runAllOrder,
  executeProbe,
  executeRunAllStep,
  PRECHECK_UNSETTLED,
  countStatuses,
  countLevels,
  validateCatalog,
  markUnavailable,
  partitionRows,
  unavailableReason,
  type Clock,
} from './runner';

function definition(overrides: Partial<ProbeDefinition>): ProbeDefinition {
  return {
    id: 'test.probe',
    level: 'baseline',
    category: 'Test',
    probe: 'probe',
    expected: 'expected',
    expectedResult: 'denied',
    severity: 'low',
    ownerArea: 'sandbox',
    spec: 'Transport',
    run: async () => pass('ok', 'ok'),
    ...overrides,
  };
}

const fixedClock: Clock = {
  now: (() => { let t = 0; return () => (t += 25); })(),
  timeLabel: () => '12:00:00',
};

describe('createRows', () => {
  it('starts every probe pending with a placeholder result', () => {
    const rows = createRows([definition({ id: 'a.b' }), definition({ id: 'c.d', level: 'destructive', expectedResult: 'revoked' })]);
    expect(rows.map((row) => row.status)).toEqual(['pending', 'pending']);
    expect(rows.every((row) => row.lastRun === '-')).toBe(true);
    expect(rows[0].evidence).toBe('Click run, or run all');
    expect(rows[1].evidence).toMatch(/Never part of run all/);
  });
});

describe('run-all gating', () => {
  it('excludes destructive probes and preserves catalog order', () => {
    const rows = createRows([
      definition({ id: 'base.one' }),
      definition({ id: 'kill.me', level: 'destructive', expectedResult: 'revoked' }),
      definition({ id: 'runtime.two', level: 'runtime-mediated' }),
      definition({ id: 'adv.three', level: 'safe-adversarial' }),
    ]);
    expect(runAllOrder(rows)).toEqual(['base.one', 'runtime.two', 'adv.three']);
    expect(isRunAllEligible({ level: 'destructive' })).toBe(false);
    expect(isRunAllEligible({ level: 'baseline' })).toBe(true);
    expect(isRunAllEligible({ level: 'destructive', precheck: async () => null })).toBe(true);
  });
});

describe('executeProbe', () => {
  it('merges the probe result and stamps timing', async () => {
    const patch = await executeProbe({ run: async () => fail('bad', 'leaked') }, fixedClock);
    expect(patch.status).toBe('fail');
    expect(patch.observed).toBe('bad');
    expect(patch.lastRun).toMatch(/^12:00:00 \/ \d+ms$/);
  });

  it('turns a throwing probe into a warning instead of propagating', async () => {
    const patch = await executeProbe({ run: async () => { throw new TypeError('kaboom'); } }, fixedClock);
    expect(patch.status).toBe('warning');
    expect(patch.observed).toBe('Probe error');
    expect(patch.evidence).toBe('TypeError: kaboom');
  });
});

describe('counts', () => {
  it('tallies statuses and levels', () => {
    const counts = countStatuses([{ status: 'pass' }, { status: 'pass' }, { status: 'info' }, { status: 'fail' }]);
    expect(counts).toMatchObject({ pass: 2, info: 1, fail: 1, pending: 0, running: 0, warning: 0, skipped: 0 });
    expect(countLevels([{ level: 'baseline' }, { level: 'destructive' }, { level: 'destructive' }]))
      .toEqual({ 'baseline': 1, 'runtime-mediated': 0, 'safe-adversarial': 0, 'destructive': 2 });
  });
});

describe('validateCatalog', () => {
  it('accepts well-formed definitions', () => {
    expect(validateCatalog([definition({ id: 'a.b' }), definition({ id: 'kill.x', level: 'destructive', expectedResult: 'revoked' })])).toEqual([]);
  });

  it('rejects duplicate or malformed ids and revoked/destructive mismatches', () => {
    const problems = validateCatalog([
      definition({ id: 'a.b' }),
      definition({ id: 'a.b' }),
      definition({ id: 'NoDots' }),
      definition({ id: 'kill.x', level: 'destructive', expectedResult: 'allowed' }),
      definition({ id: 'base.y', expectedResult: 'revoked' }),
      definition({ id: 'spec.less', spec: '' }),
    ]);
    expect(problems).toEqual([
      'duplicate id: a.b',
      'malformed id: NoDots',
      "kill.x: destructive probes must expect 'revoked' or 'denied'",
      "base.y: only destructive probes may expect 'revoked'",
      'spec.less: missing spec reference',
    ]);
  });
});

describe('executeRunAllStep', () => {
  const clock: Clock = { now: () => 0, timeLabel: () => 't' };
  const neverRun = async () => { throw new Error('the destructive run must not fire in run all'); };

  it('records a settled precheck and never fires the destructive run', async () => {
    const patch = await executeRunAllStep({ level: 'destructive', run: neverRun, precheck: async () => pass('Prevented', 'refused') }, clock);
    expect(patch).toMatchObject({ status: 'pass', observed: 'Prevented', evidence: 'refused' });
  });

  it('leaves the row pending for a manual run when the precheck cannot settle it', async () => {
    const patch = await executeRunAllStep({ level: 'destructive', run: neverRun, precheck: async () => null }, clock);
    expect(patch).toMatchObject({ ...PRECHECK_UNSETTLED, lastRun: '-' });
  });

  it('does nothing for a destructive probe without a precheck', async () => {
    expect(await executeRunAllStep({ level: 'destructive', run: neverRun }, clock)).toEqual({});
  });

  it('runs non-destructive probes in full', async () => {
    const patch = await executeRunAllStep({ level: 'baseline', run: async () => fail('Bad', 'x') }, clock);
    expect(patch.status).toBe('fail');
  });
});

describe('display order', () => {
  it('floats only failures, preserves order within groups and restores resolved rows', () => {
    const rows = markUnavailable(createRows([
      definition({ id: 'origin.null' }),
      definition({ id: 'csp.meta.first' }),
      definition({ id: 'runtime.relay.query', domains: ['relay'] }),
      definition({ id: 'child.prevent' }),
      definition({ id: 'frame.lock.blob', level: 'destructive' }),
    ]), new Set());
    rows[0].status = 'pass';
    rows[1].status = 'fail';
    rows[3].status = 'warning';
    rows[4].status = 'fail';
    const displayed = () => partitionRows(rows).runnable.map((row) => row.id);
    expect(displayed()).toEqual(['csp.meta.first', 'frame.lock.blob', 'origin.null', 'child.prevent']);
    expect(partitionRows(rows).unavailable.map((row) => row.id)).toEqual(['runtime.relay.query']);
    expect(runAllOrder(rows)).toEqual(['origin.null', 'csp.meta.first', 'child.prevent']);
    rows[1].status = 'running';
    expect(displayed()).toEqual(['frame.lock.blob', 'origin.null', 'csp.meta.first', 'child.prevent']);
    rows[1].status = 'pass';
    rows[4].status = 'pending';
    expect(displayed()).toEqual(['origin.null', 'csp.meta.first', 'child.prevent', 'frame.lock.blob']);
  });
});

describe('domain availability', () => {
  const def = (id: string, domains?: string[]): ProbeDefinition => ({
    id, level: 'runtime-mediated', category: 'c', probe: id, expected: 'e', expectedResult: 'present',
    severity: 'low', ownerArea: 'Runtime', spec: 's', run: async () => pass('ok', 'ok'), ...(domains ? { domains } : {}),
  });

  it('needs at least one of a probe\'s domains', () => {
    expect(unavailableReason(def('a.b'), new Set())).toBeNull();
    expect(unavailableReason(def('a.b', ['relay']), new Set(['relay']))).toBeNull();
    expect(unavailableReason(def('a.b', ['identity', 'storage']), new Set(['storage']))).toBeNull();
    expect(unavailableReason(def('a.b', ['relay']), new Set())).toBe('Needs window.napplet.relay; this shell does not expose it');
    expect(unavailableReason(def('a.b', ['identity', 'storage']), new Set())).toBe('Needs one of window.napplet.identity, window.napplet.storage; this shell does not expose any of them');
  });

  it('skips unavailable rows, keeps them out of run all, and sinks them below the runnable ones', () => {
    const rows = markUnavailable(createRows([def('a.relay', ['relay']), def('b.plain'), def('c.theme', ['theme'])]), new Set(['theme']));
    expect(rows.map((row) => row.status)).toEqual(['skipped', 'pending', 'pending']);
    expect(runAllOrder(rows)).toEqual(['b.plain', 'c.theme']);
    const { runnable, unavailable } = partitionRows(rows);
    expect(runnable.map((row) => row.id)).toEqual(['b.plain', 'c.theme']);
    expect(unavailable.map((row) => row.id)).toEqual(['a.relay']);
  });
});
