/** Connection codes: JSON -> deflate -> base64url, so a WebRTC handshake fits in a QR code. */
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function encodeSignal(obj) { return b64(await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw'))); }
export async function decodeSignal(s) { return JSON.parse(new TextDecoder().decode(await pipe(unb64(s.trim()), new DecompressionStream('deflate-raw')))); }
/** Split/reassemble binary payloads for the data channel (16 KB chunks are safe on every browser). */
export const CHUNK = 16 * 1024;
export function* chunks(buf, size = CHUNK) { const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += size) yield u.slice(i, i + size); }
export class Reassembler {
  constructor(size) { this.size = size; this.parts = []; this.got = 0; }
  push(ab) { this.parts.push(new Uint8Array(ab)); this.got += ab.byteLength; return this.got >= this.size; }
  bytes() { const out = new Uint8Array(this.got); let o = 0; for (const p of this.parts) { out.set(p, o); o += p.length; } return out; }
}
