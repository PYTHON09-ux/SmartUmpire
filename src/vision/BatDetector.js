import { Kalman1D } from './kalman.js';
/** Bat tracker over detector boxes. The tip is an ESTIMATE (box corner farthest from the hands);
 *  it is null when hands are not visible rather than guessed. Detection boxes are axis-aligned,
 *  so tip accuracy degrades when the bat is diagonal. */
export class BatTracker {
  constructor(o = {}) { this.o = { minConf: 0.35, maxMissed: 8, gate: 0.25, historyLen: 240, ...o }; this.reset(); }
  reset() { this.kx = new Kalman1D(30); this.ky = new Kalman1D(30); this.state = 'searching'; this.missed = 0; this.t = null; this.history = []; this.size = { w: 0, h: 0 }; this.tip = null; this.motion = null; }
  update(dets, t, wristMid = null) {
    const good = dets.filter(d => d.conf == null || d.conf >= this.o.minConf), tracking = this.state === 'tracking' || this.state === 'lost-temp';
    let px = null, py = null;
    if (tracking) { const dt = Math.max(1e-3, t - this.t); this.kx.predict(dt); this.ky.predict(dt); px = this.kx.x0; py = this.ky.x0 === undefined ? null : this.ky.x0; }
    const ref = wristMid ?? (tracking ? { x: px, y: py } : null);
    let best = null, bd = this.o.gate;
    for (const d of good) { const dist = ref ? Math.hypot(d.x - ref.x, d.y - ref.y) : 0; if (dist < bd || (!ref && (!best || d.conf > best.conf))) { bd = dist; best = d; } }
    if (best) {
      if (!tracking) { this.kx.init(best.x); this.ky.init(best.y); } else { this.kx.update(best.x); this.ky.update(best.y); }
      this.missed = 0; this.state = 'tracking'; this.size = { w: best.w, h: best.h }; this.tip = wristMid ? this.estimateTip(best, wristMid) : null;
      const sp = Math.hypot(this.kx.x1, this.ky.x1);
      this.motion = { speed: sp, angleDeg: sp > 0.02 ? Math.atan2(this.ky.x1, this.kx.x1) * 180 / Math.PI : null, estimated: true };
      this.push(t, best.x, best.y, best.conf, true);
    } else if (tracking) {
      this.tip = null;
      if (++this.missed > this.o.maxMissed) this.state = 'lost'; else this.state = 'lost-temp';
      this.push(t, px, py, null, false);
    }
    this.t = t; return this.snapshot();
  }
  estimateTip(d, hands) {
    const cs = [[d.x - d.w / 2, d.y - d.h / 2], [d.x + d.w / 2, d.y - d.h / 2], [d.x - d.w / 2, d.y + d.h / 2], [d.x + d.w / 2, d.y + d.h / 2]];
    const [x, y] = cs.reduce((a, c) => (Math.hypot(c[0] - hands.x, c[1] - hands.y) > Math.hypot(a[0] - hands.x, a[1] - hands.y) ? c : a));
    return { x, y, estimated: true };
  }
  push(t, x, y, conf, measured) { this.history.push({ t, x, y, conf, measured, tip: this.tip }); if (this.history.length > this.o.historyLen) this.history.shift(); }
  snapshot() { return { state: this.state, size: this.size, tip: this.tip, motion: this.motion, history: this.history }; }
}
