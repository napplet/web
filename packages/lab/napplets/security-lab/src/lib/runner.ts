// Probe execution state, kept out of the Svelte component so the gating rules
// (what "run all" may touch, how destructive probes are armed) are unit-testable.

import { errorText, type ProbeResult, type ProbeStatus } from './probe-result';
import type { ProbeDefinition, ProbeLevel } from './probes/types';

export interface ProbeRow extends ProbeDefinition, ProbeResult {
  lastRun: string;
}

export const INITIAL_RESULT: ProbeResult = { observed: 'Not run', evidence: 'Click run, or run all', status: 'pending' };
export const DESTRUCTIVE_INITIAL_RESULT: ProbeResult = {
  observed: 'Not run',
  evidence: 'Never part of run all. Its run button fires immediately: a compliant shell revokes and removes this napplet, so no result will appear here. If a result does appear, the shell did not revoke.',
  status: 'pending',
};

export const PRECHECKED_INITIAL_RESULT: ProbeResult = {
  observed: 'Not run',
  evidence: 'Run all first checks whether the shell refuses this outright, which cannot trip revocation. If it does not, the run button performs the session-ending test.',
  status: 'pending',
};

export function initialResult(definition: Pick<ProbeDefinition, 'level' | 'precheck' | 'expectedResult'>): ProbeResult {
  if (definition.level !== 'destructive') return INITIAL_RESULT;
  if (definition.expectedResult === 'denied') {
    return {
      status: 'pending',
      observed: 'Manual only',
      evidence: "May end this session. Check the host for an enforced frame-src 'none' violation. Revocation alone is inconclusive.",
    };
  }
  return definition.precheck ? PRECHECKED_INITIAL_RESULT : DESTRUCTIVE_INITIAL_RESULT;
}

export function createRows(definitions: readonly ProbeDefinition[]): ProbeRow[] {
  return definitions.map((definition) => ({ ...definition, ...initialResult(definition), lastRun: '-' }));
}

/**
 * Destructive probes can end the session on a compliant shell, so "run all" never
 * runs them. It does run their precheck when they have one: that can never
 * trip revocation, and settles the probe when the shell prevented the action.
 */
export function isRunAllEligible(definition: Pick<ProbeDefinition, 'level' | 'precheck'>): boolean {
  return definition.level !== 'destructive' || typeof definition.precheck === 'function';
}

export const PRECHECK_UNSETTLED: ProbeResult = {
  observed: 'Needs manual run',
  evidence: 'The shell did not refuse the action outright, so the remaining test ends the session on a compliant shell. Its run button fires immediately; if a result appears afterwards, the shell did not revoke.',
  status: 'pending',
};

/** Run-all step: the full probe, or only the precheck for a destructive probe. Never throws. */
export async function executeRunAllStep(row: Pick<ProbeRow, 'run' | 'level' | 'precheck'>, clock: Clock = wallClock): Promise<Partial<ProbeRow>> {
  if (row.level !== 'destructive') return executeProbe(row, clock);
  const precheck = row.precheck;
  if (!precheck) return {};
  const patch = await executeProbe({ run: async () => (await precheck()) ?? PRECHECK_UNSETTLED }, clock);
  return patch.status === 'pending' ? { ...patch, lastRun: '-' } : patch;
}

/**
 * Why a probe cannot run in this shell, or null when it can: it needs at least
 * one of its NAP domains and the shell exposes none of them.
 */
export function unavailableReason(definition: Pick<ProbeDefinition, 'domains'>, exposed: ReadonlySet<string>): string | null {
  const domains = definition.domains ?? [];
  if (!domains.length || domains.some((domain) => exposed.has(domain))) return null;
  const names = domains.map((domain) => `window.napplet.${domain}`);
  return `Needs ${names.length === 1 ? names[0] : `one of ${names.join(', ')}`}; this shell does not expose ${names.length === 1 ? 'it' : 'any of them'}`;
}

export const UNAVAILABLE_OBSERVED = 'Not runnable here';

/** Mark every probe whose domains the shell does not expose as skipped, with the reason. */
export function markUnavailable(rows: readonly ProbeRow[], exposed: ReadonlySet<string>): ProbeRow[] {
  return rows.map((row) => {
    const reason = unavailableReason(row, exposed);
    return reason ? { ...row, status: 'skipped', observed: UNAVAILABLE_OBSERVED, evidence: reason } : row;
  });
}

export function isUnavailable(row: Pick<ProbeRow, 'observed' | 'status'>): boolean {
  return row.status === 'skipped' && row.observed === UNAVAILABLE_OBSERVED;
}

/** Display failures first without changing the catalog order used by run all. */
export function partitionRows<T extends Pick<ProbeRow, 'observed' | 'status'>>(rows: readonly T[]): { runnable: T[]; unavailable: T[] } {
  const failures: T[] = [];
  const other: T[] = [];
  const unavailable: T[] = [];
  for (const row of rows) {
    if (row.status === 'fail') failures.push(row);
    else if (isUnavailable(row)) unavailable.push(row);
    else other.push(row);
  }
  return { runnable: [...failures, ...other], unavailable };
}

export function runAllOrder(rows: readonly ProbeRow[]): string[] {
  return rows.filter((row) => isRunAllEligible(row) && !isUnavailable(row)).map((row) => row.id);
}

export interface Clock {
  now(): number;
  timeLabel(): string;
}

export const wallClock: Clock = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  timeLabel: () => new Date().toLocaleTimeString(),
};

/** Execute one probe and return the patch to merge into its row. Never throws. */
export async function executeProbe(row: Pick<ProbeRow, 'run'>, clock: Clock = wallClock): Promise<Partial<ProbeRow>> {
  const started = clock.now();
  const stamp = () => `${clock.timeLabel()} / ${(clock.now() - started).toFixed(0)}ms`;
  try {
    const result = await row.run();
    return { ...result, lastRun: stamp() };
  } catch (err) {
    return { observed: 'Probe error', evidence: errorText(err), status: 'warning', lastRun: stamp() };
  }
}

export type StatusCounts = Record<ProbeStatus, number>;

export function countStatuses(rows: readonly Pick<ProbeRow, 'status'>[]): StatusCounts {
  const counts: StatusCounts = { pending: 0, running: 0, pass: 0, fail: 0, warning: 0, skipped: 0, info: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

export function countLevels(rows: readonly Pick<ProbeRow, 'level'>[]): Record<ProbeLevel, number> {
  const counts: Record<ProbeLevel, number> = { 'baseline': 0, 'runtime-mediated': 0, 'safe-adversarial': 0, 'destructive': 0 };
  for (const row of rows) counts[row.level] += 1;
  return counts;
}

/** Ids must be unique and dotted (`area.detail`) so e2e selectors stay stable. */
export function validateCatalog(definitions: readonly ProbeDefinition[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const definition of definitions) {
    if (seen.has(definition.id)) problems.push(`duplicate id: ${definition.id}`);
    seen.add(definition.id);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(definition.id)) problems.push(`malformed id: ${definition.id}`);
    if (!definition.spec) problems.push(`${definition.id}: missing spec reference`);
    if (definition.level === 'destructive' && !['revoked', 'denied'].includes(definition.expectedResult)) problems.push(`${definition.id}: destructive probes must expect 'revoked' or 'denied'`);
    if (definition.level !== 'destructive' && definition.expectedResult === 'revoked') problems.push(`${definition.id}: only destructive probes may expect 'revoked'`);
  }
  return problems;
}
