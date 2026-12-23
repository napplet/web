# FLOW

## Processing a clock interval

The shell chooses a processor, offers a format and clock, then asks it to work on particular intervals. A thumbnail processor might receive two video frame numbers and finish the second first. Each request carries its own ID so the shell can associate either result with the correct interval.

This non-normative guide follows the [NAP-FLOW draft](https://github.com/napplet/naps/pull/170). Its Web binding depends on the [proposed Web payload and transfer rules](https://github.com/napplet/naps/pull/166). The current [NIP-5D wire wording](https://github.com/nostr-protocol/nips/pull/2303) still specifies JSON objects. Binary FLOW support is experimental pending that change.

The shell and one authorized processor share the existing private connection. They can work offline once the processor and inputs are available. FLOW has no network or signer dependencies. URLs, format names and records resembling operations in other domains stay inert, even if the session has other grants.

## Example processor

This example accepts a local format that averages the brightness of a row of eight-bit values. The format name and calculation are illustrative. An unsupported format can be declined by closing its handle.

```ts
import { flow } from '@napplet/sdk/flow'

if (window.napplet?.flow) {
  flow.onOpened(handle => {
    if (handle.format !== 'example.row-mean') {
      handle.close()
      return
    }

    handle.onPull(({ id, payload }) => {
      if (!(payload instanceof Uint8Array) || payload.length === 0) {
        handle.fail(id, 'Expected one nonempty row')
        return
      }
      const total = payload.reduce((sum, pixel) => sum + pixel, 0)
      handle.reply(id, total / payload.length)
    })
  })
}
```

`flow.onOpened` and the per-handle listeners each return an unsubscribe function. Register the listeners synchronously during opening for cross-kind order. The binding retains deliveries of each kind up to local limits while waiting for the first listener. A late `onClosed` listener receives the terminal reason.

## Work and cancellation

| Handle member | Use |
| --- | --- |
| `flowId`, `format` | Identify this flow and the agreed interpretation of its data. |
| `ticksPerSecond`, `capacity` | Read the fixed clock and maximum outstanding work. |
| `onPull` | Receive `{ id, start, length, payload }`. Repeated or overlapping intervals have distinct IDs. |
| `reply`, `fail` | Answer a live pull with a value or a nonempty error string. |
| `onCancel` | Stop asynchronous work for a delivered pull when the shell cancels it or its local deadline expires. |
| `signal`, `onSignal` | Exchange format-specific control data independently of pull capacity. |
| `close`, `onClosed` | Retire work and observe the final reason. |

A successful send returns `true` for local acceptance. A cancelled or previously answered pull returns `false` on a later reply. The shell selects deadlines and mints fresh flow and pull IDs. The guest tracks live work and relies on that freshness guarantee. It discards buffered pulls cancelled before delivery. To chain processors, the shell submits the result as input to a fresh pull on the next authorized flow.

## Buffer ownership

A `FlowValue` can contain finite scalar values, text, nulls, dense lists, plain records, fixed `ArrayBuffer` stores and numeric typed views. Shared stores, ports, cycles and `DataView` are excluded. Copying is the default. If a buffer belongs exclusively to this recipient, a sender can transfer it with the local `transfer` option.

```ts
import type { FlowHandle } from '@napplet/sdk/flow'

function sendHistogram(handle: FlowHandle, id: string, bins: readonly number[]) {
  const values = new Uint32Array(bins)
  return handle.reply(id, values, { transfer: [values.buffer] })
}
```

The receiver gets the view's original type, offset, length and backing bytes. Aliases within the payload remain aliases. A small view can expose a large buffer, so isolate confidential data first. A successful transfer detaches the listed buffers. Invalid values or duplicate, unreachable or detached transfer entries throw before emission. A local refusal leaves ownership with the sender. Cancellation after a successful transfer cannot restore it.

See the [runtime binding](/packages/shim) for installation, [core](/packages/core) for the embeddable factory and [conformance package](/packages/conformance) for a local shell fixture.
