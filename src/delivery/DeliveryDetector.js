/**
 * Proposes the start and end of each delivery from the ball track. It only PROPOSES: the app
 * asks the umpire to confirm. Looks for a ball that moves fast, in a consistent direction towards
 * the striker's end of the image, over several consecutive real detections. A stationary ball,
 * a ball moving the wrong way (throw-back to the bowler) or a lone false detection do not trigger.
 */
export class DeliveryDetector {
  constructor(o = {}) { this.o = { minPoints: 4, window: 0.3, minSpeed: 0.12, consistency: 0.75, endGap: 0.5, cooldown: 1.5, ...o }; this.reset(); }
  reset() { this.buf = []; this.active = false; this.startT = null; this.lastSeen = null; this.cool = -Infinity; }
  /** @param entry {t, ball:{x,y}|null}  @param dirSign +1 if the striker's end is to the right in the image, -1 if left */
  update(entry, dirSign) {
    const ev = [], { t } = entry, b = entry.ball;
    if (b) { this.buf.push({ t, x: b.x, y: b.y }); this.lastSeen = t; }
    this.buf = this.buf.filter(p => t - p.t <= this.o.window);
    if (!this.active && t >= this.cool && this.buf.length >= this.o.minPoints) {
      const p = this.buf, steps = p.slice(1).map((q, i) => (q.x - p[i].x) * dirSign), good = steps.filter(s => s > 0).length / steps.length;
      const speed = Math.abs(p.at(-1).x - p[0].x) / Math.max(1e-3, p.at(-1).t - p[0].t);
      if (good >= this.o.consistency && speed >= this.o.minSpeed && (p.at(-1).x - p[0].x) * dirSign > 0) { this.active = true; this.startT = p[0].t; ev.push({ type: 'start', t: this.startT }); }
    }
    if (this.active && this.lastSeen != null && t - this.lastSeen > this.o.endGap) { this.active = false; this.cool = t + this.o.cooldown; this.buf = []; ev.push({ type: 'end', t: this.lastSeen, startT: this.startT }); }
    return ev;
  }
}
