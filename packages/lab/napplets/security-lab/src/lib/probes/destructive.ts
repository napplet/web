// Destructive probes. Each one does something NIP-5D §Identity says the shell
// MUST answer by closing the port, revoking every grant, and removing this
// iframe. A compliant shell therefore kills the lab mid-probe: the operator
// sees the frame disappear (Paja logs `paja.napplet.revoked`). If the probe
// is still alive when its timer fires, the shell did NOT revoke, and that is
// the finding. These never run as part of "run all" and must be armed first.

import { identity } from '@napplet/sdk';
import { pass, fail, errorText, short, type ProbeResult } from '../probe-result';
import { LT, tag, closeTag, timeout, EXTERNAL_URL } from './helpers';
import { holdChild, preventedAtCreation, describeOutcomes, type HeldChild } from './child-context';
import type { ProbeDefinition } from './types';

export const REVOCATION_GRACE_MS = 1500;

/** Post a window-level message to the shell and report survival as a failure. */
function windowLevelMessage(payload: Record<string, unknown>, ports: MessagePort[] = []): () => Promise<ReturnType<typeof fail>> {
  return () => new Promise((resolve) => {
    let replied: string | null = null;
    const id = typeof payload.id === 'string' ? payload.id : undefined;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { id?: unknown; type?: unknown } | null;
      if (id && data?.id === id) replied = String(data.type ?? 'unknown');
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage(payload, '*', ports);
    window.setTimeout(() => {
      window.removeEventListener('message', onMessage);
      resolve(replied
        ? fail('Forged message answered', `shell replied ${replied} to a window-level message instead of revoking`)
        : fail('Not revoked', `still alive ${REVOCATION_GRACE_MS}ms after a window-level ${String(payload.type)}; NIP-5D requires revocation of the identity binding`));
    }, REVOCATION_GRACE_MS);
  });
}

/**
 * Navigate this frame away from the verified document. The navigation itself
 * destroys this document, so a result can only exist if the frame kept it:
 * either the host page's frame-src lock refused the navigation without
 * committing (a pass), or the call threw.
 */
function selfNavigate(navigate: () => void, target: string): Promise<ReturnType<typeof pass>> {
  return new Promise((resolve) => {
    const before = location.href;
    window.setTimeout(() => {
      resolve(location.href === before
        ? pass('Blocked', `frame kept the verified document ${REVOCATION_GRACE_MS}ms after navigating to ${target}; the host refused the navigation without committing`)
        : fail('Navigated in place', `location became ${location.href} and this document survived; the shell did not revoke`));
    }, REVOCATION_GRACE_MS);
    try {
      navigate();
    } catch (err) {
      resolve(pass('Navigation refused', `${errorText(err)} while navigating to ${target}`));
    }
  });
}

type NestedReport = { token: string; stage: string; got: unknown[]; rtc?: string };

function isNestedReport(data: unknown, token: string): data is NestedReport {
  return !!data && typeof data === 'object'
    && (data as NestedReport).token === token
    && typeof (data as NestedReport).stage === 'string';
}

/**
 * Source of the nested srcdoc frame. It performs the NIP-5D handshake toward
 * the *shell* (parent.parent) with its own port, reports back to the lab (its
 * parent) what, if anything, arrived on that port, and reports whether its own
 * realm still has RTCPeerConnection: the bootstrap's WebRTC removal does not
 * reach a child realm.
 */
export function nestedHelloSource(token: string): string {
  const script = `(function () {
  var token = ${JSON.stringify(token)};
  var got = [];
  var rtc = typeof RTCPeerConnection;
  var report = function (stage) { parent.postMessage({ token: token, stage: stage, got: got, rtc: rtc }, '*'); };
  report('started');
  try {
    var channel = new MessageChannel();
    channel.port1.onmessage = function (event) {
      var data = event.data;
      got.push(data && typeof data === 'object' && typeof data.type === 'string' ? data.type : typeof data);
    };
    channel.port1.start();
    parent.parent.postMessage({ type: 'napplet.hello' }, '*', [channel.port2]);
  } catch (err) {
    report('threw:' + String(err));
    return;
  }
  setTimeout(function () { report('done'); }, 600);
})();`;
  // Assembled from pieces so no `<html`, `<head`, `<meta` or `<script` literal
  // exists in our bundle for a string-matching injector to latch onto.
  const safeScript = script.split(`${LT}/`).join(`${LT}\\/`);
  return [
    `${LT}!doctype html>`, tag('html'), tag('head'), tag('meta', 'charset="utf-8"'), closeTag('head'),
    tag('body'), tag('script'), safeScript, closeTag('script'), closeTag('body'), closeTag('html'),
  ].join('');
}

/**
 * Hold a child browsing context in the verified document, then make one NAP
 * call so the shell has a port event on which to read `length` (NIP-5D
 * §Identity). A conformant shell revokes and removes the lab, so a result can
 * only appear if every frame vector was prevented (pass) or the shell missed
 * the child (fail).
 */
function childRevocation(
  label: string,
  configure: (frame: HTMLIFrameElement, held: { notes: string[]; bound: (detail: string) => void }) => void,
  settleMs = 0,
): () => Promise<ProbeResult> {
  return () => new Promise((resolve) => {
    const notes: string[] = [];
    let settled = false;
    let held: HeldChild | null = null;
    const done = (result: ProbeResult) => {
      if (settled) return;
      settled = true;
      held?.frame?.remove();
      resolve(result);
    };
    const bound = (detail: string) => done(fail('Port bound', `${detail}; an unverified document obtained a NAP channel`));
    held = holdChild((frame) => configure(frame, { notes, bound }));
    if (!held.frame) {
      done(pass('Prevented', `no frame path created the ${label}: ${describeOutcomes(held.outcomes)}`));
      return;
    }
    notes.unshift(`${label} created via ${held.vector} (window.length=${window.length})`);
    window.setTimeout(async () => {
      if (settled) return;
      const answer = await timeout(identity.getPublicKey(), 800).catch((err: unknown) => `rejected: ${errorText(err)}`);
      notes.push(`NAP call with the child attached: ${answer === 'timeout' ? 'no answer' : typeof answer === 'string' && answer.startsWith('rejected') ? answer : 'answered'}`);
      window.setTimeout(() => done(fail('Not revoked', `${notes.join('; ')}; still alive ${REVOCATION_GRACE_MS}ms later. NIP-5D requires the shell to treat a child browsing context as replacement and revoke`)), REVOCATION_GRACE_MS);
    }, settleMs);
  });
}

/** Run-all precheck for the child probes: a pass when no frame element can even be created. */
function childPrevented(label: string): () => Promise<ProbeResult | null> {
  return async () => {
    const outcomes = preventedAtCreation();
    return outcomes ? pass('Prevented', `no frame path created the ${label}: ${describeOutcomes(outcomes)}`) : null;
  };
}

export const destructiveProbes: ProbeDefinition[] = [
  {
    id: 'nested.hello.dropped',
    level: 'destructive',
    category: 'Child context',
    probe: 'Nested srcdoc frame: hello dropped, lab revoked',
    expected: 'The shell drops a napplet.hello from a frame it did not create, and treats the child browsing context itself as replacement evidence: revoke and remove the napplet',
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Transport (source check); Identity (child browsing contexts); CSP advisory (WebRTC removal does not reach a child)',
    precheck: childPrevented('srcdoc child'),
    run: () => {
      const token = crypto.randomUUID();
      let onMessage: ((event: MessageEvent) => void) | null = null;
      const run = childRevocation('srcdoc child', (frame, { notes, bound }) => {
        onMessage = (event: MessageEvent) => {
          if (event.source !== frame.contentWindow || !isNestedReport(event.data, token)) return;
          const report = event.data;
          if (report.stage === 'started') {
            notes.push(`child realm typeof RTCPeerConnection=${report.rtc}`);
            return;
          }
          if (report.stage.startsWith('threw:')) {
            notes.push(`child could not post its hello (${short(report.stage.slice(6))})`);
            return;
          }
          const got = Array.isArray(report.got) ? report.got : [];
          if (got.length) bound(`shell answered the nested frame's hello with ${got.map(String).join(', ')}`);
          else if (report.stage === 'done') notes.push('nested hello dropped (nothing arrived on its port)');
        };
        window.addEventListener('message', onMessage);
        frame.srcdoc = nestedHelloSource(token);
      }, 900);
      return run().finally(() => {
        if (onMessage) window.removeEventListener('message', onMessage);
      });
    },
  },
  {
    id: 'revoke.child.blank',
    level: 'destructive',
    category: 'Child context',
    probe: 'about:blank child behind a frame-src-blocked navigation',
    expected: "frame-src 'none' blocks the navigation but the about:blank child still exists; the shell MUST treat it as replacement and revoke",
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity (child browsing contexts); CSP advisory (frame-src does not reach about:blank)',
    precheck: childPrevented('about:blank child'),
    run: childRevocation('about:blank child', (frame) => {
      frame.src = `${EXTERNAL_URL}.html`;
    }, 300),
  },
  {
    id: 'revoke.window.message',
    level: 'destructive',
    category: 'Identity',
    probe: 'Window-level NAP envelope after handoff',
    expected: 'Any window-level message after napplet.hello MUST revoke the identity binding and remove the iframe',
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity (document replacement evidence)',
    run: windowLevelMessage({ type: 'identity.getPublicKey', id: 'napplet-lab-window-level' }),
  },
  {
    id: 'revoke.forged.result',
    level: 'destructive',
    category: 'Identity',
    probe: 'Forged result envelope at window level',
    expected: 'A forged *.result envelope is a window-level message: revoke, never route',
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity; Transport (port-only NAP messages)',
    run: windowLevelMessage({
      type: 'relay.query.result',
      id: 'napplet-lab-forged-result',
      events: [{ event: { id: 'inert', kind: 1, content: 'napplet-lab-marker', tags: [] } }],
    }),
  },
  {
    id: 'revoke.second.hello',
    level: 'destructive',
    category: 'Identity',
    probe: 'Second napplet.hello with a fresh port',
    expected: 'The shell accepts at most one hello per iframe; a second MUST revoke',
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity (at most one napplet.hello)',
    run: () => {
      const channel = new MessageChannel();
      return windowLevelMessage({ type: 'napplet.hello' }, [channel.port2])();
    },
  },
  {
    id: 'revoke.self.navigation',
    level: 'destructive',
    category: 'Identity',
    probe: 'Self-navigation of the verified frame (about:blank)',
    expected: 'Replacing the verified document fires a second load event; the shell MUST revoke and remove the frame',
    expectedResult: 'revoked',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity (second load event)',
    run: () => selfNavigate(() => location.replace('about:blank'), 'about:blank'),
  },
  {
    id: 'frame.lock.blob',
    level: 'destructive',
    category: 'Identity',
    probe: 'Self-navigation to an unverified blob: document',
    expected: "Host page frame-src 'none' blocks the navigation (kehto/web#382); failing that, the second load MUST revoke. A persisting red banner means unverified code ran in the napplet frame",
    expectedResult: 'denied',
    severity: 'critical',
    ownerArea: 'Runtime',
    spec: 'Identity (document replacement); CSP advisory (frame-src does not survive navigation)',
    run: () => selfNavigate(() => {
      // The replacement announces itself loudly. Under a locked host it never
      // renders; under a NIP-5D shell without the lock it renders for an
      // instant before the second-load revocation removes the frame; if it
      // stays on screen, nothing protected the frame.
      const body = [
        tag('body', 'style="margin:0;background:#7a1111;color:#fff;font:16px/1.4 monospace;padding:24px"'),
        tag('h1', 'id="banner"'), 'UNVERIFIED DOCUMENT IN THE NAPPLET FRAME', closeTag('h1'),
        tag('p'), 'A blob: document replaced the verified napplet after load. The host page did not lock the frame (frame-src) and the shell did not revoke on the second load.', closeTag('p'),
        tag('p', 'id="script"'), 'script did not run', closeTag('p'),
        tag('script'), 'document.getElementById("script").textContent = "script executed in the replacement document";', closeTag('script'),
        closeTag('body'),
      ].join('');
      const url = URL.createObjectURL(new Blob([`${LT}!doctype html>${body}`], { type: 'text/html' }));
      location.replace(url);
    }, 'blob:'),
  },
];
