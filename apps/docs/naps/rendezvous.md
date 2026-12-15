# RENDEZVOUS

## Live sessions across shells

This non-normative guide follows the [NAP-RENDEZVOUS proposal](https://github.com/napplet/naps/pull/163) at revision `9feb17a`. That proposal is **not on the NAP track yet**: it carries no track label, its open questions (including how it relates to NAP-WEBRTC) are unresolved, and both the wire surface and this binding may change or be withdrawn. The proposal text governs every field and behavior described here.

When the runtime exposes `window.napplet.rendezvous`, a napplet can host, discover, join, and talk inside a live multi-user session — a shared whiteboard, a co-editor, a jam, a watch party, a multiplayer game — with peers on other shells and devices. The napplet declares what kind of session it wants; the shell owns consent, signaling, discovery adverts, invites, NAT traversal, and every peer connection. Napplets never see private keys, signaling keys, TURN credentials, peer connections, raw addresses, SDP, or ICE candidates. Talking to other napplets in the same shell is still [INC](./inc).

Import `rendezvous` from `@napplet/sdk` or `@napplet/sdk/rendezvous`; root exports include prefixed helpers such as `rendezvousHost` and `rendezvousSend`. The dedicated subpath also provides bare aliases such as `host` and `send`.

```ts
import { rendezvous, isRendezvousFailure } from '@napplet/sdk/rendezvous';

if (window.napplet?.rendezvous) {
  const sub = rendezvous.onEvent((event) => {
    if (event.type === 'peer') updateRoster(event.peer, event.state);
    if (event.type === 'message') applyStroke(event.from, event.payload);
  });
  const { session } = await rendezvous.host({ protocol: 'whiteboard/1', title: 'Team sketch' });
  shareRoomCode(session.room);
  await rendezvous.send(session.id, { stroke: [0, 0, 10, 10] });
}
```

## Hosting, discovering, and joining

`host(request)` needs only a `protocol` label such as `"whiteboard/1"`. Everything else has a default: the `"default"` channel, `scope: "all"`, an `"unlisted"` access gate with a runtime-minted room id, `"ephemeral"` identity, `"direct"` privacy, `"auto"` admission (`"host"` for `"network"` and `"invite"` gates), and reliable ordered delivery. Use a separate `channel` when one napplet needs both a reliable and a lossy session in the same room. The returned `session` is the shell's snapshot of what it actually established; read it rather than assuming your request was honored as written.

`list({ protocol })` returns listings you are eligible to see and `complete: false` when a discovery source failed. Listing `title` and `summary` come from remote hosts: render them as plain text. `join` takes exactly one target — a `listingId` from `list`, an `inviteId` from an `invite` event, or a raw `room` together with its `protocol`. Passphrases are consumed by the runtime and never leave it.

Hosts can call `update` to change a listing (setting `status: "closed"` hides it without closing connections), `invite` to send encrypted invitations (`"sent"` means delivery was accepted, not that anyone joined), and `admit` to decide `request` events when admission is `"host"`. Guests calling these get `"policy denied"`.

## Privacy and identity never downgrade silently

Request `privacy: "relayed"` when your users must not learn each other's IP addresses. A shell that cannot guarantee that fails with `"privacy unsupported"` instead of falling back to `"direct"`. Likewise `identity: "account"` fails with `"identity unavailable"` when no account is signed in. Check `info().features` (`"relayed-privacy"`, `"account-identity"`, `"admission"`, `"bytes"`, `"unreliable"`, …) before relying on optional behavior, and offer a fallback the user chooses.

A peer's `pubkey` is the peer's Nostr account only when its `identity` is `"account"`; otherwise it is a transport key. Never treat an ephemeral peer as a known person.

## Messages, bytes, and events

`send` and `sendBytes` resolve once the runtime queued the payload, not when anyone received it. Omit `to` to broadcast to every joined peer, or pass a `peer.id`. With nobody joined they reject with `"no peers"`; a saturated queue rejects with `"queue full"`. Bytes travel as canonical padded base64 and arrive as `bytes` events, never as `message`. Retrying after a timeout can duplicate an application message, so carry your own sequence numbers when it matters.

`onEvent` registers a local listener only and sends nothing on the wire; closing its handle detaches just that listener. Events arrive in causal order per session: a peer's `joined` comes before its messages, and `closed` is terminal. After `close()` or a `closed` event the shell drops late events for that session. Calling `close` again is harmless and emits no second `closed`. Every `message` and `bytes` payload is untrusted remote input; validate it.

## Results and failures

Each method resolves with the fields named in the proposal's API table. An error result rejects with a `RendezvousError` whose `reason` is one of the proposal's failure reasons (`"no peers"`, `"ice failed"`, `"signaling unavailable"`, `"policy denied"`, `"privacy unsupported"`, `"identity unavailable"`, `"rejected"`, `"timeout"`, `"full"`, `"unsupported"`, `"queue full"`, `"invalid request"`) and whose `message` is the runtime's text for people. Use `isRendezvousFailure(error)` to recognize one across bundle boundaries. A lost response is different: the binding's own transport timeout rejects with a plain `Error` and no `reason`.

```ts
try {
  await rendezvous.join({ protocol: 'jam/1', room, privacy: 'relayed' });
} catch (error) {
  if (isRendezvousFailure(error) && error.reason === 'privacy unsupported') offerDirectJoin();
  else throw error;
}
```

## Declaring the domain

Declare `rendezvous` as required (`R`) only when live sessions are the napplet's core task; otherwise declare it optional (`O`) and check `window.napplet?.rendezvous` before use. The vite plugin infers the bare domain from `@napplet/sdk/rendezvous` and `@napplet/nap/rendezvous` imports and from direct `window.napplet.rendezvous` reads. Declaring the domain opens no session and grants no consent.

## Conformance scope

Conformance validates the ten request envelopes against the constraints each schema row states for itself (enums, ranges, conditional fields, join-target exclusivity, canonical base64, no explicit `null`), tolerates unknown `HostRequest` and `JoinRequest` fields as the proposal requires, and rejects result envelopes emitted by napplets. Limits that depend on `info()` and the ambiguous "UTF-8 chars" length rule are only enforced where both readings agree. The reference shell is a deterministic stub with no relays, peers, or account: sessions are endpoint-scoped, sends reject with `"no peers"`, relayed privacy and account identity fail closed, invites are refused as `"unsupported"`, and close is idempotent. It proves the napplet-facing wire shape, not live cross-shell sessions or the `rendezvous/1` signaling profile, which is runtime-side and out of scope for these packages.
