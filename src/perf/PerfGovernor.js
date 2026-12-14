/** Keeps the UI responsive on weak phones: widens the gap between inference runs (and pose runs)
 *  when measured latency exceeds a budget, and tightens it again when there is headroom. */
export class PerfGovernor {
  constructor({ budgetMs = 80, maxInferEvery = 250, maxPoseEvery = 400 } = {}) { this.b = budgetMs; this.max = { i: maxInferEvery, p: maxPoseEvery }; this.inferEvery = 0; this.poseEvery = 100; this.win = []; this.level = 0; }
  observe(inferMs, poseMs = 0) {
    this.win.push(inferMs + poseMs); if (this.win.length < 15) return this.decision();
    const avg = this.win.reduce((a, b) => a + b, 0) / this.win.length; this.win = [];
    if (avg > this.b) { this.inferEvery = Math.min(this.max.i, (this.inferEvery || 30) * 1.4); this.poseEvery = Math.min(this.max.p, this.poseEvery * 1.3); this.level++; }
    else if (avg < this.b * 0.5 && this.level > 0) { this.inferEvery = this.inferEvery < 35 ? 0 : this.inferEvery / 1.4; this.poseEvery = Math.max(100, this.poseEvery / 1.3); this.level--; if (this.level === 0) { this.inferEvery = 0; this.poseEvery = 100; } }
    return this.decision();
  }
  decision() { return { inferEvery: Math.round(this.inferEvery), poseEvery: Math.round(this.poseEvery), level: this.level }; }
}
