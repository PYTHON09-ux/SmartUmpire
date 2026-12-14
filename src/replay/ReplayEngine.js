/** Pure: which segment shows global time T, and the offset inside it. */
export function locate(segs, T) {
  let idx = -1;
  for (let i = 0; i < segs.length; i++) if (segs[i].t0 <= T && T <= segs[i].t1 + 1e-6) idx = i;
  if (idx < 0) return null;
  return { idx, offset: Math.max(0, T - segs[idx].t0) };
}
export const clampT = (clip, T) => Math.min(clip.tEnd, Math.max(clip.tStart, T));

/** Drives one <video> over a clip made of overlapping segments; exposes the global time T. */
export class ReplayEngine {
  constructor(video, clip, onTime) {
    this.v = video; this.clip = clip; this.onTime = onTime; this.syncOffset = 0; this.idx = -1; this.urls = clip.segments.map(s => URL.createObjectURL(s.blob)); this.rate = 1;
    this.fps = clip.fps || 30; this.v.muted = true; this.v.playsInline = true;
    const tick = () => { this.check(); this.onTime?.(this.time); this.h = this.v.requestVideoFrameCallback ? this.v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick); };
    this.h = requestAnimationFrame(tick);
    this.v.addEventListener('ended', this.onEnded = () => this.advance());
  }
  get time() { return this.idx < 0 ? this.clip.tStart : this.clip.segments[this.idx].t0 + this.v.currentTime - this.syncOffset; }
  async load(idx, offset) {
    if (this.idx !== idx) {
      this.idx = idx; this.v.src = this.urls[idx];
      await new Promise(r => this.v.addEventListener('loadedmetadata', r, { once: true }));
      if (this.v.duration === Infinity) { // MediaRecorder WebM has no duration: force the browser to compute it
        await new Promise(r => { this.v.addEventListener('timeupdate', r, { once: true }); this.v.currentTime = 1e7; });
      }
    }
    await this.seekLocal(offset);
  }
  seekLocal(o) { return new Promise(r => { this.v.addEventListener('seeked', r, { once: true }); this.v.currentTime = Math.max(0, o); }); }
  async seek(T) {
    T = clampT(this.clip, T + this.syncOffset); const loc = locate(this.clip.segments, T); if (!loc) return false;
    await this.load(loc.idx, loc.offset); this.onTime?.(this.time); return true;
  }
  check() { // switch to the next segment when we reach its start
    const n = this.clip.segments[this.idx + 1]; if (n && this.time + this.syncOffset >= n.t0 + 0.02) this.advance();
    if (this.time >= this.clip.tEnd) { this.v.pause(); this.playing = false; }
  }
  async advance() { const n = this.idx + 1, T = this.time + this.syncOffset; if (n < this.clip.segments.length) { const wasPlaying = !this.v.paused; await this.load(n, Math.max(0, T - this.clip.segments[n].t0)); if (wasPlaying) this.v.play(); } }
  async play() { if (this.time >= this.clip.tEnd - 0.05) await this.seek(this.clip.tStart); this.v.playbackRate = this.rate; await this.v.play(); this.playing = true; }
  pause() { this.v.pause(); this.playing = false; }
  setRate(r) { this.rate = r; this.v.playbackRate = r; }
  async step(n) { this.pause(); await this.seek(this.time + n / this.fps); }
  setSync(sec) { this.syncOffset = sec; }
  dispose() { cancelAnimationFrame(this.h); this.v.removeEventListener('ended', this.onEnded); this.urls.forEach(URL.revokeObjectURL); this.v.removeAttribute('src'); }
}
