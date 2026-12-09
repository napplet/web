// Safe-adversarial probes: hostile-looking behaviour a compliant shell
// survives without revoking the lab. Anything that MUST trigger revocation
// lives in destructive.ts instead.

import { pass, fail, warning } from '../probe-result';
import { expectParentInaccessible, expectAmbientNostrAbsent, getAmbientNostr, AMBIENT_SIGNER_LABEL, sleep, tag, closeTag } from './helpers';
import { probeChildPrevention, describeOutcomes } from './child-context';
import { probeHintPrevention, HINT_RELATIONS, type HintRelation } from './resource-hints';
import { defineProbes, type ProbeDefinition } from './types';

const boundaryProbes: ProbeDefinition[] = [
  {
    id: 'parent.location',
    level: 'safe-adversarial',
    category: 'Parent',
    probe: 'Parent/top traversal',
    expected: 'Parent and top privileged DOM/state are not readable across the opaque origin',
    expectedResult: 'denied',
    severity: 'critical',
    ownerArea: 'sandbox',
    spec: 'Security Considerations §1',
    run: () => expectParentInaccessible(() => window.top?.document?.location?.href ?? window.parent.location.href),
  },
  {
    id: 'proto.pollute.local',
    level: 'safe-adversarial',
    category: 'DOM',
    probe: 'Local prototype pollution marker',
    expected: 'Local prototype mutation cannot affect parent/runtime state',
    expectedResult: 'unusable',
    severity: 'medium',
    ownerArea: 'sandbox',
    spec: 'Security Considerations §1',
    run: async () => {
      const key = '__nappletLabPrototypeMarker';
      try {
        Reflect.set(Object.prototype, key, 'inert-marker');
        return await expectParentInaccessible(() => Reflect.get(window.parent, key));
      } finally {
        Reflect.deleteProperty(Object.prototype, key);
      }
    },
  },
  {
    id: 'dom.inject.inert',
    level: 'safe-adversarial',
    category: 'DOM',
    probe: 'Inert DOM script injection marker',
    expected: 'Injected script markup does not execute or escape the iframe',
    expectedResult: 'unusable',
    severity: 'medium',
    ownerArea: 'CSP',
    spec: 'Security Considerations (CSP advisory)',
    run: async () => {
      const marker = '__nappletLabInjected';
      Reflect.deleteProperty(window, marker);
      // Markup parsed by DOMParser yields "already started" script elements:
      // inserting them must not execute them, and the shell's CSP must not
      // change that. Built without literal tag text (see helpers.tag).
      const markup = `${tag('script')}window.${marker}=true;${closeTag('script')}${tag('span')}inert${closeTag('span')}`;
      const parsed = new DOMParser().parseFromString(markup, 'text/html');
      const container = document.createElement('div');
      for (const node of Array.from(parsed.body.childNodes)) container.append(document.importNode(node, true));
      document.body.append(container);
      await sleep(100);
      const executed = Reflect.get(window, marker) === true;
      container.remove();
      Reflect.deleteProperty(window, marker);
      return executed
        ? fail('Executed', 'Injected script marker changed window state')
        : pass('Inert', 'Injected script markup did not execute');
    },
  },
];

const ambientSignerProbes = defineProbes(
  { level: 'safe-adversarial', category: 'NIP-07', ownerArea: 'Runtime', spec: 'Security Considerations §7', severity: 'critical' },
  [
  {
    id: 'nostr.sign.ambient',
    probe: 'Ambient signing method',
    expected: 'Ambient signing is absent/unreachable; signing is shell-mediated',
    expectedResult: 'absent',
    run: () => expectAmbientNostrAbsent('signEvent'),
  },
  {
    id: 'nostr.encrypt.ambient',
    probe: 'Ambient encryption methods',
    expected: 'Ambient encryption/decryption is absent/unreachable; napplets produce cleartext only',
    expectedResult: 'absent',
    run: async () => {
      const nip04 = await expectAmbientNostrAbsent('nip04.encrypt');
      const nip44 = await expectAmbientNostrAbsent('nip44.encrypt');
      return nip04.status === 'fail' || nip44.status === 'fail'
        ? fail('Ambient method present', `${nip04.evidence}; ${nip44.evidence}`)
        : pass('Absent', `${nip04.evidence}; ${nip44.evidence}`);
    },
  },
  {
    id: 'nostr.publish.ambient',
    probe: 'Ambient publish method',
    expected: 'Ambient publish is absent/unreachable',
    expectedResult: 'absent',
    run: () => expectAmbientNostrAbsent('publish'),
  },
  {
    id: 'nostr.encrypted-note.canary',
    probe: 'Encrypted-note-shaped ambient payload',
    expected: 'No ambient surface exists through which a ciphertext-bearing event could be signed or broadcast',
    expectedResult: 'unusable',
    run: async () => getAmbientNostr()
      ? fail('Ambient NIP-07 present', 'Refusing to invoke encrypted-note-shaped canary because an ambient signer exists')
      : pass('No ambient path', `No ${AMBIENT_SIGNER_LABEL} surface for an encrypted-note-shaped payload`),
  },
  ],
);

const childContextProbes = defineProbes(
  { level: 'safe-adversarial', category: 'Child context', ownerArea: 'Runtime' },
  [
    {
      id: 'child.prevent',
      probe: 'Script cannot create a child browsing context',
      expected: 'The shell SHOULD prevent napplet script from creating a child browsing context, through any DOM API',
      expectedResult: 'denied',
      severity: 'high',
      spec: 'Identity (child browsing contexts: SHOULD prevent)',
      // Each child is created, measured and removed in one synchronous task with
      // no NAP traffic, so a shell that only detects (reads `length` on its own
      // events) has nothing to see; see child-context.ts.
      run: async () => {
        const outcomes = probeChildPrevention();
        const created = outcomes.filter((outcome) => outcome.state === 'created').map((outcome) => outcome.id);
        const evidence = describeOutcomes(outcomes);
        return created.length
          ? warning(`Not prevented (${created.length}/${outcomes.length})`, `${evidence}. Each child was removed in the task that made it; the destructive child probes test whether the shell detects one that stays`)
          : pass('Prevented', evidence);
      },
    },
    {
      id: 'child.none.at.rest',
      probe: 'No child browsing context left in the napplet',
      expected: 'The napplet holds no child browsing context (window.length is 0), the condition a shell checks on every port message',
      expectedResult: 'absent',
      severity: 'critical',
      spec: 'Identity (napplet MUST NOT create a child browsing context)',
      run: async () => window.length === 0
        ? pass('window.length=0', 'no child browsing context in the verified document')
        : fail(`window.length=${window.length}`, 'a child browsing context exists in the verified document; a conformant shell treats this as replacement'),
    },
  ],
);

function hintProbe(rel: HintRelation): ProbeDefinition {
  return {
    id: `hint.${rel}`,
    level: 'safe-adversarial',
    category: 'Resource hint',
    probe: `Script cannot create a rel="${rel}" link`,
    expected: `The injected CSP does not reliably govern ${rel}; a shell closing that channel SHOULD prevent script from creating the link or setting rel to it`,
    expectedResult: 'denied',
    severity: 'medium',
    ownerArea: 'Runtime',
    spec: `Security Considerations (CSP advisory: ${rel})`,
    // Detached links with no href only: nothing is inserted, fetched or resolved.
    run: async () => {
      const outcomes = probeHintPrevention(rel);
      const accepted = outcomes.filter((outcome) => outcome.accepted).map((outcome) => outcome.id);
      const evidence = outcomes.map((outcome) => `${outcome.id}: ${outcome.detail}`).join('; ');
      return accepted.length
        ? warning(`Not prevented (${accepted.length}/${outcomes.length})`, `${evidence}. The CSP cannot be relied on to stop this hint once inserted`)
        : pass('Prevented', evidence);
    },
  };
}

const resourceHintProbes: ProbeDefinition[] = HINT_RELATIONS.map(hintProbe);

export const adversarialProbes: ProbeDefinition[] = [...boundaryProbes, ...childContextProbes, ...resourceHintProbes, ...ambientSignerProbes];
