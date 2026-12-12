/** Native values JSON would omit are encoded explicitly; unknown types fail. */
export async function diagnosticValue(
  value: unknown,
  ancestors: ReadonlySet<object> = new Set(),
): Promise<unknown> {
  if (value === undefined) return { type: "Undefined" };
  if (typeof value === "bigint")
    return { type: "BigInt", value: value.toString() };
  if (typeof value === "number" && !Number.isFinite(value))
    return { type: "Number", value: String(value) };
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value))
    throw new Error(
      "A stored value is cyclic. Use a compatible application for diagnostic recovery; stored data is unchanged.",
    );
  const next = new Set([...ancestors, value]);
  const encode = (item: unknown) => diagnosticValue(item, next);
  if (value instanceof ArrayBuffer)
    return { type: "ArrayBuffer", bytes: [...new Uint8Array(value)] };
  if (ArrayBuffer.isView(value))
    return {
      type: value.constructor.name,
      bytes: [
        ...new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
      ],
    };
  if (value instanceof Date)
    return { type: "Date", value: value.toISOString() };
  if (value instanceof RegExp)
    return { type: "RegExp", source: value.source, flags: value.flags };
  if (value instanceof Blob)
    return {
      type:
        typeof File !== "undefined" && value instanceof File ? "File" : "Blob",
      mimeType: value.type,
      ...(typeof File !== "undefined" && value instanceof File
        ? { name: value.name, lastModified: value.lastModified }
        : {}),
      bytes: [...new Uint8Array(await value.arrayBuffer())],
    };
  if (value instanceof Map)
    return {
      type: "Map",
      entries: await Promise.all(
        [...value].map(async ([key, item]) => [
          await encode(key),
          await encode(item),
        ]),
      ),
    };
  if (value instanceof Set)
    return { type: "Set", values: await Promise.all([...value].map(encode)) };
  if (Array.isArray(value)) return Promise.all(value.map(encode));
  if (
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  )
    throw new Error(
      "A stored value needs a compatible application for diagnostic recovery; stored data is unchanged.",
    );
  return Object.fromEntries(
    await Promise.all(
      Object.entries(value).map(async ([key, item]) => [
        key,
        await encode(item),
      ]),
    ),
  );
}
