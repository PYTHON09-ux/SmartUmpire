/**
 * Rolling video buffer built from OVERLAPPING MediaRecorder segments.
 * A single MediaRecorder cannot drop old data and stay playable, so we record short
 * self-contained segments, start the next one slightly before the previous stops (no gap),
 * and keep only the last `keepSec`. Every segment stores its start time on the same clock
 * (performance.now()/1000) used by detection timestamps, which is how events map to video.
 * Accuracy: segment t0 is taken when recorder.start() is called; the first encoded frame can be
 * a frame or two later. The review UI exposes a manual sync nudge for this reason.
 */
export function pickMime() {
  const c = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'];
  return typeof MediaRecorder === 'undefined' ? null : c.find(m => MediaRecorder.isTypeSupported(m)) ?? null;
}
const now = () => performance.now() / 1000;

export class VideoBuffer {
  constructor(stream, { segmentSec = 4, keepSec = 14, overlapSec = 0.4, bitsPerSecond = 4_000_000 } = {}) {
    this.stream = stream; this.o = { segmentSec, keepSec, overlapSec, bitsPerSecond };
    this.segments = []; this.mime = pickMime(); this.active = null; this.timer = null; this.running = false; this.error = null;
  }
  get supported() { return !!this.mime; }
  start() {
    if (!this.mime) { this.error = 'MediaRecorder is not supported on this browser.'; return false; }
    this.running = true; this.rotate(); return true;
  }
  rotate() {
    if (!this.running) return;
    const prev = this.active, next = this.begin();
    if (prev) setTimeout(() => prev.rec.state !== 'inactive' && prev.rec.stop(), this.o.overlapSec * 1000);
    this.active = next; this.prune();
    this.timer = setTimeout(() => this.rotate(), this.o.segmentSec * 1000);
  }
  begin() {
    const rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: this.o.bitsPerSecond });
    const seg = { t0: now(), t1: null, blob: null, mime: this.mime, rec }, chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { seg.t1 = now(); seg.blob = new Blob(chunks, { type: this.mime }); delete seg.rec; };
    rec.onerror = e => { this.error = e.error?.message ?? 'Recorder error'; };
    rec.start(); this.segments.push(seg); return { rec, seg };
  }
  prune() { const cutoff = now() - this.o.keepSec; this.segments = this.segments.filter(s => s.t1 == null || s.t1 > cutoff); }
  /** Finished segments (plus the live one, closed on demand) covering [tA, tB]. */
  async getRange(tA, tB) {
    if (this.active?.rec.state === 'recording') { const a = this.active; await new Promise(r => { a.rec.addEventListener('stop', r, { once: true }); a.rec.stop(); }); this.rotate_after_flush(); }
    return this.segments.filter(s => s.blob && s.t1 >= tA && s.t0 <= tB).map(({ t0, t1, blob, mime }) => ({ t0, t1, blob, mime }));
  }
  rotate_after_flush() { clearTimeout(this.timer); if (this.running) { this.active = this.begin(); this.timer = setTimeout(() => this.rotate(), this.o.segmentSec * 1000); } }
  stop() { this.running = false; clearTimeout(this.timer); this.active?.rec.state === 'recording' && this.active.rec.stop(); }
}
