import { encodeSignal, decodeSignal, chunks, Reassembler } from './codec.js';
/**
 * Phone-to-device link over a WebRTC data channel. No server: the two devices exchange a
 * connection code (QR or pasted text) once. Video previews are sent as small JPEGs over the same
 * channel; clips are sent as chunked binary. A public STUN server is optional and only helps
 * devices on different networks find each other (no video or data passes through it).
 */
export class Link {
  constructor({ stun = true } = {}) {
    this.pc = new RTCPeerConnection({ iceServers: stun ? [{ urls: 'stun:stun.l.google.com:19302' }] : [] });
    this.fns = new Set(); this.cur = null; this.chain = Promise.resolve(); this.busy = 0; this.state = 'new';
    this.pc.onconnectionstatechange = () => { this.state = this.pc.connectionState; this.emit({ t: '_state', state: this.state }); };
  }
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  emit(m) { this.fns.forEach(f => f(m)); }
  get open() { return this.dc?.readyState === 'open'; }
  gathered() { return new Promise(res => { if (this.pc.iceGatheringState === 'complete') return res(); const done = () => { if (this.pc.iceGatheringState === 'complete') { this.pc.removeEventListener('icegatheringstatechange', done); res(); } }; this.pc.addEventListener('icegatheringstatechange', done); setTimeout(res, 5000); }); }
  setup(dc) { this.dc = dc; dc.binaryType = 'arraybuffer'; dc.onopen = () => this.emit({ t: '_open' }); dc.onclose = () => this.emit({ t: '_close' }); dc.onmessage = e => this.recv(e.data); }
  async createOffer() { this.setup(this.pc.createDataChannel('umpire')); await this.pc.setLocalDescription(await this.pc.createOffer()); await this.gathered(); return encodeSignal(this.pc.localDescription.toJSON()); }
  async acceptOffer(code) { this.pc.ondatachannel = e => this.setup(e.channel); await this.pc.setRemoteDescription(await decodeSignal(code)); await this.pc.setLocalDescription(await this.pc.createAnswer()); await this.gathered(); return encodeSignal(this.pc.localDescription.toJSON()); }
  async acceptAnswer(code) { await this.pc.setRemoteDescription(await decodeSignal(code)); }
  send(obj) { if (this.open) this.dc.send(JSON.stringify(obj)); }
  async drain() { while (this.open && this.dc.bufferedAmount > 1_000_000) await new Promise(r => { this.dc.bufferedAmountLowThreshold = 256_000; this.dc.addEventListener('bufferedamountlow', r, { once: true }); setTimeout(r, 500); }); }
  /** Serialised so chunks of two payloads never interleave. Previews pass lossy=true and are dropped while busy. */
  sendBlob(meta, blob, { lossy = false } = {}) {
    if (!this.open || (lossy && this.busy)) return Promise.resolve(false);
    this.busy++; const job = this.chain.then(async () => { const buf = await blob.arrayBuffer(); this.send({ t: 'blob-start', meta, size: buf.byteLength }); for (const c of chunks(buf)) { await this.drain(); if (!this.open) return false; this.dc.send(c); } return true; });
    this.chain = job.catch(() => {}).finally(() => { this.busy--; }); return job;
  }
  recv(d) {
    if (typeof d === 'string') { const m = JSON.parse(d); if (m.t === 'blob-start') { this.cur = { meta: m.meta, r: new Reassembler(m.size) }; if (m.size === 0) this.finish(); } else this.emit(m); return; }
    if (this.cur && this.cur.r.push(d)) this.finish();
  }
  finish() { const { meta, r } = this.cur; this.cur = null; this.emit({ t: 'blob', meta, bytes: r.bytes() }); }
  close() { this.dc?.close(); this.pc.close(); }
}
