// LAB · small helpers for Binance's public archive: fetch with retries, unzip one file, run jobs side by side.
import zlib from 'node:zlib';

export const FILES = 'https://data.binance.vision/';

/** The body as a Buffer (or text); null when the file doesn't exist. */
export async function get(url, as) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return as === 'text' ? await res.text() : Buffer.from(await res.arrayBuffer());
      if (res.status === 404) return null;
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (i === 5) throw new Error(`${url}: ${e.message}`);
      await new Promise(r => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

/** The single file inside a zip. */
export function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), dir = buf.readUInt32LE(end + 16);
  const method = buf.readUInt16LE(dir + 10), crc = buf.readUInt32LE(dir + 16), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42);
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(start, start + size);
  const text = method === 8 ? zlib.inflateRawSync(raw) : raw;
  if (zlib.crc32(text) !== crc) throw new Error('bad checksum');
  return text.toString('utf8');
}

export async function pool(items, width, job) {
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (next < items.length) await job(items[next++]); }));
}
