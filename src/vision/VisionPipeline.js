import { BallTracker } from './TrackingEngine.js';
import { CLASSES } from './classes.js';

/** Main-thread glue: feeds frames to the worker (one in flight at a time, so slow devices simply
 *  process fewer frames instead of queueing), then runs the tracker on the results. */
export class VisionPipeline {
  constructor() { this.worker = null; this.busy = false; this.tracker = new BallTracker(); this.dets = []; this.track = this.tracker.snapshot(); this.stats = { fps: 0, ms: 0 }; this._n = 0; this._t0 = performance.now(); this.error = null; this.ready = false; }
  load(buffer) {
    this.dispose();
    this.worker = new Worker(new URL('../workers/vision.worker.js', import.meta.url), { type: 'module' });
    return new Promise((res, rej) => {
      this.worker.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { this.ready = true; this.worker.onmessage = e => this.onMsg(e.data); res(m.size); }
        else if (m.type === 'error') { this.error = m.message; rej(new Error(m.message)); }
      };
      this.worker.postMessage({ type: 'init', buffer, numClasses: CLASSES.length });
    });
  }
  onMsg(m) {
    this.busy = false;
    if (m.type === 'error') { this.error = m.message; return; }
    this.dets = m.dets; this.stats.ms = m.ms; this._n++;
    const now = performance.now(); if (now - this._t0 >= 1000) { this.stats.fps = Math.round(this._n * 1000 / (now - this._t0)); this._n = 0; this._t0 = now; }
    this.track = this.tracker.update(m.dets.filter(d => CLASSES[d.cls] === 'tennis_ball'), m.t);
  }
  async process(video) {
    if (!this.ready || this.busy || !video.videoWidth) return;
    this.busy = true;
    const t = performance.now() / 1000, bmp = await createImageBitmap(video); // t ≈ capture time; ±1 frame jitter
    this.worker.postMessage({ type: 'frame', bitmap: bmp, t }, [bmp]);
  }
  dispose() { this.worker?.terminate(); this.worker = null; this.ready = false; this.busy = false; this.tracker.reset(); }
}
