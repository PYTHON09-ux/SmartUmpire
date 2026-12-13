import { BallTracker } from './TrackingEngine.js';
/** Simulated ball for exercising tracker + overlays WITHOUT a model. Output is synthetic, carries
 *  source:'demo' and conf:null, and the UI shows a permanent "DEMO" banner while it runs. */
export class DemoSource {
  constructor() { this.tracker = new BallTracker(); this.track = this.tracker.snapshot(); this.dets = []; this.stats = { fps: 30, ms: 0 }; this.ready = true; this.batSnap = null; this.wicketSnap = null; this.batsmanSnap = null; this.start = performance.now(); }
  async process() {
    const t = (performance.now() - this.start) / 1000, ph = (t % 3) / 2.2; // 2.2 s flight, then pause
    const drop = Math.sin(t * 7) > 0.8; // deliberate gaps to exercise recovery
    if (ph > 1 || drop) this.dets = [];
    else this.dets = [{ cls: 0, conf: null, x: 0.5 + 0.02 * ph, y: 0.2 + 0.6 * ph - 0.25 * Math.sin(Math.PI * ph), w: 0.012, h: 0.012, source: 'demo' }];
    this.track = this.tracker.update(this.dets, t);
  }
  setContext() {} newDelivery() { this.tracker.reset(); }
  dispose() {}
}
