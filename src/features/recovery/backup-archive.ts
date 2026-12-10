import { Inflate, zipSync, type Zippable } from "fflate";
import {
  MAX_BACKUP_BYTES,
  MAX_EXPANDED_BYTES,
  MAX_BACKUP_ENTRIES,
  mebibytes,
} from "./backup-model";

const decoder = new TextDecoder("utf-8", { fatal: true });
const ASSET_PATH = /^assets\/[0-9a-f-]+\/(original|display)$/;
const safePath = (name: string) =>
  /^(manifest\.json|book\.json|reading\.json|print\.json|recovery\/[0-9a-f-]+\.json)$/.test(
    name,
  ) || ASSET_PATH.test(name);
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++)
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes)
    crc = (crcTable[(crc ^ byte) & 255] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
interface ArchiveEntry {
  name: string;
  content: number;
  compressed: number;
  size: number;
  method: number;
  crc: number;
}
function expand(bytes: Uint8Array, entry: ArchiveEntry): Uint8Array {
  const output = new Uint8Array(entry.size);
  let written = 0;
  const append = (chunk: Uint8Array) => {
    if (written + chunk.length > output.length)
      throw new Error("Expanded ZIP entry exceeds its declared size.");
    output.set(chunk, written);
    written += chunk.length;
  };
  const compressed = bytes.subarray(
    entry.content,
    entry.content + entry.compressed,
  );
  if (entry.method === 0) append(compressed);
  else {
    const inflate = new Inflate(append);
    // Bound allocations even when a hostile deflate stream lies about its size.
    for (let offset = 0; offset < compressed.length; offset += 1024)
      inflate.push(
        compressed.subarray(offset, offset + 1024),
        offset + 1024 >= compressed.length,
      );
  }
  if (written !== entry.size || crc32(output) !== entry.crc)
    throw new Error("ZIP entry is corrupt or truncated.");
  return output;
}

// Admit the complete central directory before allocating any expanded data.
// Only ordinary single-disk ZIPs with matching local headers are supported.
export function readArchive(bytes: Uint8Array): Record<string, Uint8Array> {
  if (bytes.length < 22 || bytes.length > MAX_BACKUP_BYTES)
    throw new Error(
      `Backup is truncated or exceeds the ${mebibytes(MAX_BACKUP_BYTES)} package limit.`,
    );
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  const end = bytes.length - 22;
  if (u32(end) !== 0x06054b50 || u16(end + 4) || u16(end + 6) || u16(end + 20))
    throw new Error("Unsupported or truncated ZIP directory.");
  const count = u16(end + 10);
  let cursor = u32(end + 16);
  if (
    !count ||
    count > MAX_BACKUP_ENTRIES ||
    count !== u16(end + 8) ||
    cursor + u32(end + 12) !== end
  )
    throw new Error("Invalid ZIP entry count or directory size.");
  const names = new Set<string>();
  const entries: ArchiveEntry[] = [];
  let expanded = 0;
  let local = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50)
      throw new Error("Invalid ZIP entry.");
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const compressed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const nameLength = u16(cursor + 28);
    const next = cursor + 46 + nameLength + u16(cursor + 30) + u16(cursor + 32);
    if (
      next > end ||
      u16(cursor + 34) ||
      flags & ~0x0800 ||
      ![0, 8].includes(method)
    )
      throw new Error("Unsupported ZIP entry encoding.");
    const name = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + nameLength),
    );
    if (!safePath(name) || names.has(name))
      throw new Error("Unsafe or duplicate archive path.");
    names.add(name);
    expanded += size;
    if (expanded > MAX_EXPANDED_BYTES)
      throw new Error(
        `Backup exceeds the ${mebibytes(MAX_EXPANDED_BYTES)} expanded limit.`,
      );
    if (
      u32(cursor + 42) !== local ||
      local + 30 > u32(end + 16) ||
      u32(local) !== 0x04034b50
    )
      throw new Error("Invalid ZIP local header.");
    const content = local + 30 + u16(local + 26) + u16(local + 28);
    if (
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u32(local + 14) !== u32(cursor + 16) ||
      u32(local + 18) !== compressed ||
      u32(local + 22) !== size ||
      decoder.decode(
        bytes.subarray(local + 30, local + 30 + u16(local + 26)),
      ) !== name ||
      content + compressed > u32(end + 16)
    )
      throw new Error("ZIP headers disagree.");
    local = content + compressed;
    entries.push({
      name,
      content,
      compressed,
      size,
      method,
      crc: u32(cursor + 16),
    });
    cursor = next;
  }
  if (cursor !== end || local !== u32(end + 16))
    throw new Error("Unexpected ZIP data.");
  return Object.fromEntries(
    entries.map((entry) => [entry.name, expand(bytes, entry)]),
  );
}

export function writeArchive(
  entries: Record<string, Uint8Array>,
): Uint8Array<ArrayBuffer> {
  // Pictures are already compressed; storing them avoids wasted work.
  const files: Zippable = Object.fromEntries(
    Object.entries(entries).map(([path, bytes]) => [
      path,
      ASSET_PATH.test(path) ? [bytes, { level: 0 }] : bytes,
    ]),
  );
  const bytes = zipSync(files, { level: 6 });
  readArchive(bytes);
  return new Uint8Array(bytes);
}
