import { Kalman1D } from './kalman.js';
/**
 * Single-ball tracker. Coordinates are normalised image coords (0..1).
 * History points carry `measured: true` only when a real detection supported them. Predicted
 * (gap-filling) points are flagged measured:false and must never be shown as detections.
 */
export class BallTracker {
  constructor(o = {}) {
    this.o = { minConf: 0.35, maxMissed: 6, gateBase: 0.04, gateVel: 2.5, historyLen: 240, ...o };
    this.reset();
  }
  reset() { this.kx = new Kalman1D(); this.ky = new Kalman1D(); this.id = 0; this.state = 'searching'; this.missed = 0; this.hits = 0; this.t = null; this.history = []; this.size = { w: 0, h: 0 }; }

  /** @param dets [{x,y,w,h,conf}] ball detections only. @param t seconds */
  update(dets, t) {
    const good = dets.filter(d => d.conf == null || d.conf >= this.o.minConf);
    if (this.state === 'tracking' || this.state === 'lost-temp') {
      const dt = Math.max(1e-3, t - this.t); this.kx.predict(dt); this.ky.predict(dt);
      const px = this.kx.x0, py = this.ky.x0, gate = this.o.gateBase + this.o.gateVel * Math.hypot(this.kx.x1, this.ky.x1) * dt;
      let best = null, bd = gate;
      for (const d of good) { const dist = Math.hypot(d.x - px, d.y - py); if (dist < bd) { bd = dist; best = d; } }
      this.t = t;
      if (best) { this.kx.update(best.x); this.ky.update(best.y); this.missed = 0; this.hits++; this.state = 'tracking'; this.size = { w: best.w, h: best.h }; this.push(t, best.x, best.y, best.conf, true); }
      else if (++this.missed > this.o.maxMissed) { this.state = 'lost'; this.push(t, px, py, null, false); }
      else { this.state = 'lost-temp'; this.push(t, px, py, null, false); }
    } else if (good.length) {
      const d = good.reduce((a, b) => ((b.conf ?? 1) > (a.conf ?? 1) ? b : a));
      this.id++; this.kx.init(d.x); this.ky.init(d.y); this.hits = 1; this.missed = 0; this.t = t; this.state = 'tracking'; this.size = { w: d.w, h: d.h };
      this.history = []; this.push(t, d.x, d.y, d.conf, true);
    } else this.t = t;
    return this.snapshot();
  }
  push(t, x, y, conf, measured) { this.history.push({ t, x, y, conf, measured }); if (this.history.length > this.o.historyLen) this.history.shift(); }
  snapshot() { return { id: this.id, state: this.state, hits: this.hits, missed: this.missed, history: this.history, size: this.size }; }
}
