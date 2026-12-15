// NAP-RENDEZVOUS proposal (napplet/naps#163 @ 9feb17a): §Schemas, §Semantics, §Wire Protocol, §Examples.
import { describe, expect, it } from 'vitest';
import { ENVELOPE_SPECS, knownEnvelopeTypes, validateEnvelope } from './envelope.js';
import { createReferenceShell } from '../shell/reference-shell.js';

const requests: Record<string, Record<string, unknown>> = {
  info: {},
  host: { request: { protocol: 'whiteboard/1' } },
  update: { sessionId: 'sess_01', patch: { status: 'full' } },
  list: { query: { protocol: 'whiteboard/1' } },
  join: { request: { protocol: 'whiteboard/1', room: 'abc123' } },
  invite: { sessionId: 'sess_01' },
  admit: { sessionId: 'sess_01', requestId: 'req_9', accept: false },
  send: { sessionId: 'sess_01', payload: { hello: true } },
  sendBytes: { sessionId: 'sess_01', bytes: 'AAEC/w==' },
  close: { sessionId: 'sess_01' },
};

const fieldErrors = (envelope: Record<string, unknown>) =>
  validateEnvelope(envelope).errors.map((error) => error.field);

describe('NAP-RENDEZVOUS envelopes', () => {
  it('registers ten requests, ten results, and the pushed event', () => {
    expect(knownEnvelopeTypes().filter((type) => type.startsWith('rendezvous.')).sort()).toEqual(
      [...Object.keys(requests).flatMap((action) => [`rendezvous.${action}`, `rendezvous.${action}.result`]), 'rendezvous.event'].sort(),
    );
    expect(ENVELOPE_SPECS['rendezvous.event'].dir).toBe('in');
  });

  it.each(Object.entries(requests))('accepts %s and rejects the napplet emitting its result', (action, payload) => {
    expect(validateEnvelope({ type: `rendezvous.${action}`, id: 'r1', ...payload })).toMatchObject({ ok: true, errors: [] });
    expect(validateEnvelope({ type: `rendezvous.${action}.result`, id: 'r1' }).errors[0].code).toBe('inbound-type-emitted');
  });

  it('rejects Example 2 (empty protocol, capacity out of range) without double-reporting', () => {
    const errors = validateEnvelope({ type: 'rendezvous.host', id: 'r2', request: { protocol: '', capacity: 999 } }).errors;
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ code: 'wrong-type', field: 'request' });
  });

  it('checks host request enums, ranges, and access conditionals', () => {
    const host = (request: Record<string, unknown>) => validateEnvelope({ type: 'rendezvous.host', id: 'r', request }).ok;
    expect(host({
      protocol: 'jam/1', protocolAddress: `30078:${'a'.repeat(64)}:jam`, channel: 'lossy', scope: 'local',
      access: { kind: 'network', network: 'list', listAddress: `30000:${'b'.repeat(64)}:friends` },
      identity: 'account', privacy: 'relayed', admission: 'host', delivery: { ordered: false, maxRetransmits: 0 },
      signaling: { relays: ['wss://relay.example/'] }, title: 'Jam', summary: '', capacity: 2,
    })).toBe(true);
    expect(host({ protocol: 'x', scope: 'galaxy' })).toBe(false);
    expect(host({ protocol: 'x', capacity: 1 })).toBe(false);
    expect(host({ protocol: 'x', delivery: { maxRetransmits: 65536 } })).toBe(false);
    expect(host({ protocol: 'x', access: { kind: 'passphrase' } })).toBe(false);
    expect(host({ protocol: 'x', access: { kind: 'network' } })).toBe(false);
    expect(host({ protocol: 'x', access: { kind: 'network', network: 'list' } })).toBe(false);
    expect(host({ protocol: 'x', signaling: { relays: ['ws://insecure.example/'] } })).toBe(false);
    expect(host({ protocol: 'x', title: '' })).toBe(false);
    expect(host({ protocol: 'x'.repeat(129) })).toBe(false);
  });

  it('tolerates unknown top-level fields on HostRequest and JoinRequest', () => {
    expect(validateEnvelope({ type: 'rendezvous.host', id: 'r', request: { protocol: 'x', futureField: 1 } }).ok).toBe(true);
    expect(validateEnvelope({ type: 'rendezvous.join', id: 'r', request: { listingId: 'l1', futureField: 1 } }).ok).toBe(true);
  });

  it('rejects explicit null on optional request fields', () => {
    expect(validateEnvelope({ type: 'rendezvous.host', id: 'r', request: { protocol: 'x', channel: null } }).ok).toBe(false);
    expect(fieldErrors({ type: 'rendezvous.send', id: 'r', sessionId: 's', payload: 1, to: null })).toEqual(['to']);
  });

  it('enforces join target exclusivity and protocol with room', () => {
    const join = (request: Record<string, unknown>) => validateEnvelope({ type: 'rendezvous.join', id: 'r', request }).ok;
    expect(join({ inviteId: 'i1' })).toBe(true);
    expect(join({ listingId: 'l1', inviteId: 'i1' })).toBe(false);
    expect(join({ room: 'abc' })).toBe(false);
    expect(join({ protocol: 'x', room: '' })).toBe(false);
  });

  it('checks list, update, and invite bounds', () => {
    expect(validateEnvelope({ type: 'rendezvous.list', id: 'r', query: { protocol: 'x', limit: 51 } }).ok).toBe(false);
    expect(validateEnvelope({ type: 'rendezvous.update', id: 'r', sessionId: 's', patch: { status: 'gone' } }).ok).toBe(false);
    expect(validateEnvelope({ type: 'rendezvous.invite', id: 'r', sessionId: 's', request: { pubkeys: [] } }).ok).toBe(false);
    expect(validateEnvelope({ type: 'rendezvous.invite', id: 'r', sessionId: 's', request: { pubkeys: ['abc'] } }).ok).toBe(false);
    expect(validateEnvelope({ type: 'rendezvous.invite', id: 'r', sessionId: 's', request: { expiresInSeconds: 59 } }).ok).toBe(false);
    expect(validateEnvelope({ type: 'rendezvous.admit', id: 'r', sessionId: 's', requestId: 'q' }).ok).toBe(false);
  });

  it('requires canonical padded base64 for sendBytes', () => {
    const bytes = (value: string) => validateEnvelope({ type: 'rendezvous.sendBytes', id: 'r', sessionId: 's', bytes: value }).ok;
    expect(bytes('')).toBe(true);
    expect(bytes('AAEC/w==')).toBe(true);
    expect(bytes('AAEC/w')).toBe(false);
    expect(bytes('AAEC/x==')).toBe(false);
    expect(bytes('AAE C/w==')).toBe(false);
  });
});

describe('NAP-RENDEZVOUS reference shell', () => {
  it('hosts an unlisted session with documented defaults (Example 1)', () => {
    const shell = createReferenceShell();
    const [result] = shell.handle({ type: 'rendezvous.host', id: 'r1', request: { protocol: 'whiteboard/1' } }) as Record<string, any>[];
    expect(result).toMatchObject({
      type: 'rendezvous.host.result', id: 'r1',
      session: { role: 'host', protocol: 'whiteboard/1', channel: 'default', state: 'connecting', identity: 'ephemeral', privacy: 'direct', admission: 'auto', delivery: { ordered: true }, maxPayloadBytes: 16384, signaling: { relays: [] } },
    });
    expect(result.session.room).toMatch(/^[0-9a-f]{64}$/);
    expect(result).not.toHaveProperty('error');
  });

  it('answers invalid requests with reason "invalid request" (Example 2)', () => {
    const shell = createReferenceShell();
    expect(shell.handle({ type: 'rendezvous.host', id: 'r2', request: { protocol: '', capacity: 999 } })).toEqual([
      expect.objectContaining({ type: 'rendezvous.host.result', id: 'r2', reason: 'invalid request', error: expect.any(String) }),
    ]);
  });

  it('fails closed on relayed privacy and account identity (Example 3)', () => {
    const shell = createReferenceShell();
    expect(shell.handle({ type: 'rendezvous.join', id: 'r3', request: { protocol: 'jam/1', room: 'abc', privacy: 'relayed' } }))
      .toEqual([expect.objectContaining({ id: 'r3', reason: 'privacy unsupported' })]);
    expect(shell.handle({ type: 'rendezvous.host', id: 'r4', request: { protocol: 'jam/1', identity: 'account' } }))
      .toEqual([expect.objectContaining({ id: 'r4', reason: 'identity unavailable' })]);
  });

  it('scopes sessions to the endpoint and enforces host-only operations (Example 5)', () => {
    const shell = createReferenceShell();
    const other = { id: 'other-endpoint', catalogId: 'other' };
    shell.registerEndpoint(other);
    const [hosted] = shell.handle({ type: 'rendezvous.host', id: 'r1', request: { protocol: 'notes/1' } }) as Record<string, any>[];
    const sessionId = hosted.session.id;
    expect(shell.handleFrom(other, { type: 'rendezvous.send', id: 'r5', sessionId, payload: { hello: true } }))
      .toEqual([{ type: 'rendezvous.send.result', id: 'r5', error: 'Unknown session.', reason: 'invalid request' }]);
    expect(shell.handle({ type: 'rendezvous.send', id: 'r6', sessionId, payload: 1 }))
      .toEqual([expect.objectContaining({ reason: 'no peers' })]);
    const [joined] = shell.handle({ type: 'rendezvous.join', id: 'r7', request: { protocol: 'notes/1', room: 'abc' } }) as Record<string, any>[];
    expect(shell.handle({ type: 'rendezvous.update', id: 'r8', sessionId: joined.session.id, patch: { status: 'full' } }))
      .toEqual([expect.objectContaining({ reason: 'policy denied' })]);
  });

  it('closes once and stays idempotent (Example 6)', () => {
    const shell = createReferenceShell();
    const [hosted] = shell.handle({ type: 'rendezvous.host', id: 'r1', request: { protocol: 'notes/1' } }) as Record<string, any>[];
    const sessionId = hosted.session.id;
    expect(shell.handle({ type: 'rendezvous.close', id: 'r6', sessionId, reason: 'done' })).toEqual([
      { type: 'rendezvous.close.result', id: 'r6' },
      { type: 'rendezvous.event', event: { type: 'closed', sessionId } },
    ]);
    expect(shell.handle({ type: 'rendezvous.close', id: 'r7', sessionId })).toEqual([{ type: 'rendezvous.close.result', id: 'r7' }]);
  });

  it('refuses invites it cannot deliver and ignores undefined actions', () => {
    const shell = createReferenceShell();
    const [hosted] = shell.handle({ type: 'rendezvous.host', id: 'r1', request: { protocol: 'notes/1' } }) as Record<string, any>[];
    expect(shell.handle({ type: 'rendezvous.invite', id: 'r2', sessionId: hosted.session.id }))
      .toEqual([expect.objectContaining({ type: 'rendezvous.invite.result', id: 'r2', reason: 'unsupported' })]);
    expect(shell.handle({ type: 'rendezvous.bogus', id: 'r3' })).toEqual([]);
  });

  it('reports the proposal minimums from info', () => {
    const shell = createReferenceShell();
    expect(shell.handle({ type: 'rendezvous.info', id: 'r1' })).toEqual([
      { type: 'rendezvous.info.result', id: 'r1', features: ['bytes'], maxPayloadBytes: 16384, maxRoomLength: 64, transports: [] },
    ]);
  });
});
