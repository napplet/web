// Catalog-level invariants. These pin what the published lab promises: which
// NIP-5D sections are covered, that nothing destructive can run unarmed, and
// that no probe ever sends a window-level message outside the destructive
// group (a compliant shell would revoke the lab mid-"run all").

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { probeCatalog, baselineProbes, runtimeProbes, adversarialProbes, destructiveProbes, LEVEL_ORDER, levelLabels } from './index';
import { validateCatalog, runAllOrder, createRows } from '../runner';
import { REQUIRED_DOMAINS, OPTIONAL_DOMAINS, NAPPLET_ID } from '../manifest';

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('probe catalog', () => {
  it('is well-formed', () => {
    expect(validateCatalog(probeCatalog)).toEqual([]);
  });

  it('orders levels baseline -> runtime -> adversarial -> destructive', () => {
    const levels = probeCatalog.map((probe) => probe.level);
    const firstIndex = LEVEL_ORDER.map((level) => levels.indexOf(level));
    expect(firstIndex).toEqual([...firstIndex].sort((a, b) => a - b));
    expect(Object.keys(levelLabels).sort()).toEqual([...LEVEL_ORDER].sort());
  });

  it('runs only revocation-free prechecks of destructive probes in run all', () => {
    const order = runAllOrder(createRows(probeCatalog));
    const prechecked = destructiveProbes.filter((probe) => probe.precheck).map((probe) => probe.id);
    expect(prechecked).toEqual(['nested.hello.dropped', 'revoke.child.blank']);
    for (const probe of destructiveProbes) expect(order.includes(probe.id), probe.id).toBe(!!probe.precheck);
    expect(order).toHaveLength(probeCatalog.length - destructiveProbes.length + prechecked.length);
  });

  it('lists the destructive probes run all can settle above the manual-only ones', () => {
    const ids = destructiveProbes.map((probe) => probe.id);
    const lastPrechecked = Math.max(...destructiveProbes.map((probe, index) => (probe.precheck ? index : -1)));
    const firstManual = destructiveProbes.findIndex((probe) => !probe.precheck);
    expect(lastPrechecked, ids.join(', ')).toBeLessThan(firstManual);
  });

  it('covers the NIP-5D boundaries the lab advertises', () => {
    const ids = probeCatalog.map((probe) => probe.id);
    expect(ids).toEqual(expect.arrayContaining([
      // Transport / sandbox
      'origin.null', 'document.srcdoc', 'document.referrer', 'popup.open',
      // CSP advisory
      'csp.meta.present', 'csp.meta.first', 'csp.baseline', 'csp.eval', 'csp.function', 'csp.wasm', 'csp.import.external',
      'network.fetch.external', 'network.websocket.external', 'worker.blob', 'base.uri', 'form.submit',
      // Storage prohibition
      'storage.local', 'storage.session', 'storage.indexeddb', 'storage.cookie', 'storage.cache', 'storage.serviceworker',
      // Namespace injection
      'runtime.namespace.present', 'runtime.namespace.shape', 'runtime.port.unreachable', 'runtime.declared.domains',
      // NIP-07 prohibition
      'nip07.window', 'nostr.sign.ambient', 'nostr.encrypt.ambient', 'nostr.publish.ambient',
      // WebRTC removal by the bootstrap (CSP advisory)
      'webrtc.removed',
      // Child browsing contexts: SHOULD prevent, napplet MUST NOT hold one
      'child.prevent', 'child.none.at.rest',
      // Resource hints the CSP does not reliably govern
      'hint.dns-prefetch', 'hint.preconnect', 'hint.prerender',
      // Child browsing contexts: shell MUST detect and revoke (destructive), incl. the nested-hello source check
      'nested.hello.dropped', 'revoke.child.blank',
      // Identity revocation (destructive)
      'revoke.window.message', 'revoke.forged.result', 'revoke.second.hello', 'revoke.self.navigation',
      // NIP-5D §Identity: host-page frame-src lock against self-replacement with unverified documents
      'frame.lock.blob',
    ]));
  });

  it('requires host navigation prevention separately from second-load revocation', () => {
    const rows = createRows(destructiveProbes);
    const lock = rows.find((row) => row.id === 'frame.lock.blob');
    expect(lock).toMatchObject({ level: 'destructive', expectedResult: 'denied', severity: 'critical' });
    expect(lock?.evidence).toContain("frame-src 'none'");
    expect(runAllOrder(rows)).not.toContain('frame.lock.blob');
    expect(rows.find((row) => row.id === 'revoke.self.navigation')?.expectedResult).toBe('revoked');
  });

  it('has a runtime probe for every declared R domain and the optional theme domain', () => {
    const runtimeIds = runtimeProbes.map((probe) => probe.id);
    for (const domain of REQUIRED_DOMAINS) {
      expect(runtimeIds.some((id) => id.startsWith(`runtime.${domain}`)), domain).toBe(true);
    }
    for (const domain of OPTIONAL_DOMAINS) {
      expect(runtimeIds.some((id) => id.startsWith(`runtime.${domain}`)), domain).toBe(true);
    }
  });

  it('retires gaps the current NIP-5D text no longer documents', () => {
    // WebRTC removal is now a MUST for browser shells, and the spec's
    // Non-Guarantees list does not mention parent.length.
    const ids = probeCatalog.map((probe) => probe.id);
    expect(ids).not.toContain('webrtc.direct');
    expect(ids).not.toContain('parent.length');
    const webrtc = probeCatalog.find((probe) => probe.id === 'webrtc.removed');
    expect(webrtc?.severity).toBe('critical');
    expect(webrtc?.ownerArea).toBe('Runtime');
  });

  it('keeps every probe that holds a child browsing context out of run all', () => {
    // NIP-5D §Identity: a shell MUST revoke a napplet whose Window has a child.
    for (const id of ['nested.hello.dropped', 'revoke.child.blank']) {
      expect(probeCatalog.find((probe) => probe.id === id)?.level, id).toBe('destructive');
    }
    const safeFiles = [
      'src/lib/probes/baseline.ts', 'src/lib/probes/baseline-sandbox.ts', 'src/lib/probes/baseline-csp.ts',
      'src/lib/probes/baseline-storage.ts', 'src/lib/probes/baseline-network.ts',
      'src/lib/probes/runtime.ts', 'src/lib/probes/adversarial.ts', 'src/lib/probes/helpers.ts', 'src/main.ts', 'src/App.svelte',
    ];
    for (const file of safeFiles) {
      expect(read(file), file).not.toMatch(/['"](?:iframe|frame|frameset|portal|fencedframe)['"]|holdChild|\.srcdoc\s*=/);
    }
    // Only child-context.ts creates frames, and the run-all battery removes
    // each child in the same synchronous task that created it.
    const childContext = read('src/lib/probes/child-context.ts');
    expect(childContext).toMatch(/export function probeChildPrevention\([^)]*\): VectorOutcome\[\]/);
    expect(childContext).not.toMatch(/async function probeChildPrevention|await /);
  });

  it('only destructive probes post window-level messages from the lab window', () => {
    // Nested-frame hello is posted from the *nested* document's realm (its source
    // text lives in a string), so it is the only allowed occurrence outside
    // destructive.ts.
    const safeFiles = [
      'src/lib/probes/baseline.ts', 'src/lib/probes/baseline-sandbox.ts', 'src/lib/probes/baseline-csp.ts',
      'src/lib/probes/baseline-storage.ts', 'src/lib/probes/baseline-network.ts', 'src/lib/probes/adversarial.ts',
      'src/lib/probes/child-context.ts', 'src/lib/probes/resource-hints.ts',
      'src/lib/probes/runtime.ts', 'src/lib/probes/helpers.ts', 'src/main.ts', 'src/App.svelte',
    ];
    for (const file of safeFiles) {
      expect(read(file), file).not.toMatch(/window\.parent\.postMessage|parent\.postMessage\(/);
    }
    // The nested hello is posted from the *nested* document's realm; its source
    // text lives in a string in destructive.ts.
    expect(read('src/lib/probes/destructive.ts')).toMatch(/window\.parent\.postMessage/);
  });

  it('never imports a window-level theme client', () => {
    expect(read('src/main.ts')).not.toMatch(/@hyprgate|installBuiltInThemeClient/);
    expect(read('src/main.ts')).toMatch(/themeGet/);
  });
});

describe('manifest declarations', () => {
  it('feed the vite build and the runtime probes from the same source', () => {
    const vite = read('vite.config.ts');
    expect(vite).toMatch(/REQUIRED_DOMAINS/);
    expect(vite).toMatch(/OPTIONAL_DOMAINS/);
    expect(vite).toMatch(/NAPPLET_ID/);
    expect(NAPPLET_ID).toBe('security-lab');
    // No R tags: a shell missing an R domain SHOULD reject the napplet, and the lab should load anywhere.
    expect([...REQUIRED_DOMAINS]).toEqual([]);
    expect([...OPTIONAL_DOMAINS]).toEqual(['identity', 'relay', 'inc', 'storage', 'resource', 'theme']);
  });

  it('the INC probe uses the public two-argument emit binding', () => {
    expect(read('src/lib/probes/runtime.ts')).toContain("inc.emit('napplet-lab:runtime-inc-probe', { inert: true });");
  });
});

describe('domain requirements', () => {
  it('names only declared domains, so a probe never needs one the manifest omits', () => {
    const declared = new Set<string>([...REQUIRED_DOMAINS, ...OPTIONAL_DOMAINS]);
    for (const probe of probeCatalog) {
      for (const domain of probe.domains ?? []) expect(declared.has(domain), `${probe.id}: ${domain}`).toBe(true);
    }
  });

  it('gives every NAP round-trip probe its domain', () => {
    for (const domain of OPTIONAL_DOMAINS) {
      const probe = runtimeProbes.find((candidate) => candidate.id.startsWith(`runtime.${domain}`));
      expect(probe?.domains, domain).toEqual([domain]);
    }
  });
});

describe('level groupings', () => {
  it('every probe lives in exactly one level file', () => {
    const grouped = [...baselineProbes, ...runtimeProbes, ...adversarialProbes, ...destructiveProbes].map((probe) => probe.id).sort();
    expect(grouped).toEqual(probeCatalog.map((probe) => probe.id).sort());
    expect(baselineProbes.every((probe) => probe.level === 'baseline')).toBe(true);
    expect(runtimeProbes.every((probe) => probe.level === 'runtime-mediated')).toBe(true);
    expect(adversarialProbes.every((probe) => probe.level === 'safe-adversarial')).toBe(true);
    expect(destructiveProbes.every((probe) => probe.level === 'destructive')).toBe(true);
  });
});

describe('artifact safety', () => {
  // Shells and tooling splice their bootstrap into the artifact by matching
  // markup such as the first CSP meta or the first <head>. Because the whole
  // app is inlined into index.html, any such literal inside our JS would be
  // matched instead and the injected </script> would cut our code in half
  // (observed with napplet-conformance's screenshot capture).
  it('keeps HTML-looking literals out of every source file that ends up inlined', () => {
    const files = [
      'src/main.ts', 'src/App.svelte', 'src/lib/csp.ts', 'src/lib/namespace.ts', 'src/lib/theme.ts',
      'src/lib/runner.ts', 'src/lib/probe-result.ts', 'src/lib/manifest.ts', 'src/lib/columns.ts', 'src/lib/preferences.ts',
      'src/lib/probe-targets.ts',
      'src/lib/probes/helpers.ts', 'src/lib/probes/baseline.ts', 'src/lib/probes/baseline-sandbox.ts', 'src/lib/probes/baseline-csp.ts',
      'src/lib/probes/baseline-storage.ts', 'src/lib/probes/baseline-network.ts', 'src/lib/probes/runtime.ts',
      'src/lib/probes/adversarial.ts', 'src/lib/probes/destructive.ts', 'src/lib/probes/index.ts',
      'src/lib/probes/child-context.ts', 'src/lib/probes/resource-hints.ts', 'src/lib/rtc.ts',
    ];
    const forbidden = /<\/?(?:meta|head|html|body|script|link|style|base)\b/i;
    for (const file of files) {
      const source = read(file);
      // Svelte markup is compiled, not inlined verbatim; only check its script block.
      const subject = file.endsWith('.svelte') ? (source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '') : source;
      // Comments never reach the minified bundle; only code and string literals matter.
      const code = subject.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
      expect(code, file).not.toMatch(forbidden);
    }
  });

  it('builds nested-frame, frame and link markup without literal tag text at authoring time', () => {
    for (const file of ['src/lib/probes/destructive.ts', 'src/lib/probes/child-context.ts', 'src/lib/probes/resource-hints.ts']) {
      expect(read(file), file).toMatch(/\btag\(|String\.fromCharCode\(60\)|\bLT\b/);
    }
  });
});
