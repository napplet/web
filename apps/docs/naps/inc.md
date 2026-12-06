# INC

Inter-napplet communication: topic publish/subscribe and point-to-point channels between napplets, routed by the runtime.

INC carries napplet-to-napplet messages only. The runtime offers its own capabilities through their own domains, never through INC topics, and it routes every topic to subscribers rather than consuming any topic itself.

## Topics

```ts
// The INC binding accepts a developer-facing convention URI when emitting:
window.napplet.inc.emit('napplet:profile/open?pubkey=abc123');

// The runtime sends topic `napplet:profile/open` with { pubkey: 'abc123' }.
// Another napplet subscribes to that exact stable topic:
const sub = window.napplet.inc.on('napplet:profile/open', (event) => {
  // `event.sender` is supplied by the runtime from the authenticated source endpoint.
  const target = (event.payload as { pubkey?: string }).pubkey;
});
```

`emit(topic, payload?)` transposes unique percent-decoded query pairs into a shallow text payload before posting the normalized message. Literal `+` stays `+`. Consumers subscribe to the stable queryless topic, and routing then uses exact equality with no query-aware, wildcard, or prefix matching. Fragments, malformed percent encoding, duplicate decoded names, and query plus explicit payload reject. Use a queryless topic with an explicit payload for structured or non-text data.

The emitter never receives its own event, and it can't set `sender`: the runtime attests it from the authenticated endpoint. Topics are fire-and-forget, so there is no delivery confirmation.

## Channels

```ts
// Open a channel to a peer endpoint identifier you got from a runtime-attested
// INC event (for example `event.sender`) or a runtime-authorized peer selection.
const channel = await window.napplet.inc.channel.open(peerId);
channel.on((event) => console.log(event.sender, event.payload));
channel.onClosed(({ reason }) => console.log('closed', reason));
channel.emit({ command: 'play', track: 3 });

// The target receives the same channel as a symmetric handle.
window.napplet.inc.channel.onOpened((handle) => {
  handle.on(() => handle.emit({ status: 'playing' }));
});
```

The runtime authorizes a channel once, on open, and never re-authorizes individual channel messages. `target`, `sender`, and `peer` are opaque runtime-assigned endpoint identifiers, not manifest `d` tags. An inbound handle means runtime policy allowed the channel, not that the target accepted it; the target can close it straight away.

The binding keeps an inbound handle until an `onOpened` handler takes it, keeps channel events until an `on` handler is attached, and replays the terminal close record to a late `onClosed` handler. Runtimes may bound those buffers, message rates, and payload sizes, but limits apply per channel: when a limit stops delivery on a channel, the runtime closes that channel and both endpoints get `inc.channel.closed` with a `reason`. Nothing is dropped silently. `channel.broadcast(payload)` either delivers to or closes each open peer channel individually, so closing one doesn't close the others.

The `@napplet/nap/inc` binding holds up to 100 unclaimed inbound handles and 100 unclaimed events per channel. Past either limit it closes the affected channel: the local handle gets the reason `buffer overflow`, and the shell reports the closure to the peer with its own reason.

## Payloads

Payloads are opaque to the runtime. It doesn't route or authorize on their content, and the receiver gets a value equal to the one sent under the projection's value model. Runtimes may measure payload size to enforce limits; an oversized topic emit is rejected before it is sent. Receivers validate payload content themselves.

## Availability

Feature-gate with `if (window.napplet?.inc)` before use; the runtime injects only available domains. Typed helpers ship from [`@napplet/nap/inc`](/packages/nap) and [`@napplet/sdk`](/packages/sdk).

This non-normative guide defers to the living [NAP-INC](https://github.com/napplet/naps/blob/master/naps/NAP-INC.md) and its [web projection](https://github.com/napplet/naps/blob/master/projections/web.md). For URI-addressed handler routing, see [`intent`](./intent).
