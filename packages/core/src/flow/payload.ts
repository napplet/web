/**
 * Check one NAP-FLOW payload without cloning it, running accessors or moving bytes.
 * The size and traversal bounds are local Web binding policy. This function is
 * self-contained so a shell can install the same check in an isolated prelude.
 *
 * @param value - Format-specific input, output or signal.
 * @param transfer - Optional list of backing stores to hand off.
 * @param onBytes - Receives the charge and distinct reachable stores, if any, on success.
 * @returns A local verdict. Only a successful handoff may move listed stores.
 * @example
 * inspectFlowPayload({ frame: new Uint8Array(4) }); // 'ok'
 */
export function inspectFlowPayload(
  value: unknown,
  transfer?: readonly ArrayBuffer[],
  onBytes?: (bytes: number, stores?: ReadonlySet<ArrayBuffer>) => void,
): 'ok' | 'invalid' | 'overloaded' {
  const maxBytes = 256 * 1024 * 1024;
  const maxNodes = 65_536;
  let bytes = 0;
  let remaining = maxNodes;
  let overloaded = false;
  let ancestors: Record<number, object> | undefined;
  let firstStore: ArrayBuffer | undefined;
  let stores: Set<ArrayBuffer> | undefined;

  function charge(count: number): boolean {
    bytes += count;
    if (bytes > maxBytes) overloaded = true;
    return !overloaded;
  }

  // Count UTF-8 bytes and JSON escapes in place. Keys also pay for the colon.
  function text(s: string, overhead = 2): boolean {
    let size = overhead + s.length;
    if (size > maxBytes - bytes) return charge(size);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c === 34 || c === 92) size++;
      else if (c < 32) size += c === 8 || c === 9 || c === 10 || c === 12 || c === 13 ? 1 : 5;
      else if (c >= 0xd800 && c <= 0xdfff) {
        const next = s.charCodeAt(i + 1);
        if (c < 0xdc00 && next >= 0xdc00 && next <= 0xdfff) {
          size += 2;
          i++;
        } else size += 5;
      } else if (c >= 0x80) size += c < 0x800 ? 1 : 2;
    }
    return charge(size);
  }

  function binary(item: object): boolean {
    // Intrinsic getters check brands even with shadowed properties. The numeric
    // view getter rejects DataView. The buffer getter rejects shared stores.
    const buffer: ArrayBuffer = ArrayBuffer.isView(item)
      ? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'buffer')!.get!.call(item)
      : item;
    if (firstStore && (firstStore === buffer || stores?.has(buffer))) return true;
    const size = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength')!.get!.call(buffer);
    if (Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'resizable')?.get?.call(buffer)) return false;
    if (size === 0) new Uint8Array(buffer, 0, 0); // Detached stores also report zero.
    // Allocate a set only for a second distinct store or a successful report.
    if (!firstStore) firstStore = buffer;
    else (stores ??= new Set<ArrayBuffer>().add(firstStore)).add(buffer);
    return charge(size);
  }

  function fields(item: object, depth: number): boolean {
    const list = Array.isArray(item);
    const keys = Reflect.ownKeys(item);
    if (list && (keys.pop() !== 'length' || item.length !== keys.length)) return false;
    if (keys.length > remaining) {
      overloaded = true;
      return false;
    }
    if (!charge(2 + Math.max(0, keys.length - 1))) return false;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (typeof key !== 'string') return false;
      if (list ? key !== String(i) : !text(key, 3)) return false;
      const field = Object.getOwnPropertyDescriptor(item, key);
      if (!field?.enumerable || !Object.hasOwn(field, 'value') || !visit(field.value, depth + 1)) return false;
    }
    return true;
  }

  function visit(item: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 32) {
      overloaded = true;
      return false;
    }
    if (item === null) return charge(4);
    if (typeof item === 'boolean') return charge(item ? 4 : 5);
    if (typeof item === 'string') return text(item);
    if (typeof item === 'number') return Number.isFinite(item) && charge(String(item).length);
    if (typeof item !== 'object') return false;
    if (ArrayBuffer.isView(item)) return binary(item);
    const prototype = Object.getPrototypeOf(item);
    if (!Array.isArray(item) && prototype !== Object.prototype && prototype !== null) {
      // Plain objects from another realm have that realm's Object.prototype.
      const ctor = Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value;
      if (Object.getPrototypeOf(prototype) !== null || typeof ctor !== 'function'
        || Function.prototype.toString.call(ctor) !== Function.prototype.toString.call(Object)) return binary(item);
    }
    // Root identity is already available. Only entries above the current depth
    // are ancestors, so siblings can share references without popping a stack.
    if (depth === 0) return fields(item, depth);
    if (item === value) return false;
    const path = ancestors ??= Object.create(null) as Record<number, object>;
    for (let i = 1; i < depth; i++) {
      if (item === path[i]) return false;
    }
    path[depth] = item;
    return fields(item, depth);
  }

  function validTransfer(list: readonly ArrayBuffer[]): boolean {
    if (!Array.isArray(list)) return false;
    const length = list.length;
    if (length === 0) return true;
    if (!stores) return length === 1 && firstStore !== undefined && list[0] === firstStore;
    if (!Number.isSafeInteger(length) || length < 0 || length > stores.size) return false;
    if (length === 1) return stores.has(list[0]);
    const listed = new Set<ArrayBuffer>();
    for (let i = 0; i < length; i++) {
      const store = list[i];
      if (!stores.has(store) || listed.has(store)) return false;
      listed.add(store);
    }
    return true;
  }

  try {
    if (!visit(value, 0)) return overloaded ? 'overloaded' : 'invalid';
    if (transfer !== undefined && !validTransfer(transfer)) return 'invalid';
    if (onBytes && firstStore && !stores) stores = new Set<ArrayBuffer>().add(firstStore);
  } catch {
    // Invalid view brands, detached stores and inaccessible descriptors.
    return 'invalid';
  }
  onBytes?.(bytes, stores);
  return 'ok';
}
