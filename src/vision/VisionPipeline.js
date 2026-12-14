import { BallTracker } from './TrackingEngine.js';
import { BatTracker } from './BatDetector.js';
import { WicketMonitor } from './StumpsDetector.js';
import { BatsmanTracker } from './BatsmanDetector.js';
import { PoseRunner } from './PoseRunner.js';
import { CLASSES } from './classes.js';

/** Main-thread glue. ONNX inference runs in a worker (one frame in flight, so slow devices just
 *  process fewer frames). Pose (MediaPipe) is optional and throttled. Trackers run on results. */
export class VisionPipeline {
  constructor() {
    this.worker = null; this.busy = false; this.ready = false; this.error = null; this.pose = null; this.lastPose = 0; this.lastInfer = 0; this.inferEvery = 0; this.poseEvery = 100; this.onFrame = null;
    this.ball = new BallTracker(); this.bat = new BatTracker(); this.wicket = new WicketMonitor(); this.batsman = new BatsmanTracker();
    this.ctx = { strikerPt: null, mapper: null }; this.dets = []; this.stats = { fps: 0, ms: 0, poseMs: 0 }; this._n = 0; this._t0 = performance.now();
    this.track = this.ball.snapshot(); this.batSnap = this.bat.snapshot(); this.wicketSnap = this.wicket.snapshot();
  }
  setContext({ roi, strikerPt, mapper }) { this.wicket.o.roi = roi; this.ctx = { strikerPt, mapper }; }
  loadDetector(buffer) {
    this.worker?.terminate();
    this.worker = new Worker(new URL('../workers/vision.worker.js', import.meta.url), { type: 'module' });
    return new Promise((res, rej) => {
      this.worker.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { this.ready = true; this.worker.onmessage = e => this.onMsg(e.data); res(m.size); }
        else if (m.type === 'error') { this.error = m.message; rej(new Error(m.message)); }
      };
      this.worker.postMessage({ type: 'init', buffer, numClasses: CLASSES.length });
    });
  }
  async loadPose(buffer) { this.pose = new PoseRunner(); await this.pose.load(buffer); return this.pose.delegate; }
  get batsmanSnap() { return this.batsman.latest; }

  onMsg(m) {
    this.busy = false;
    if (m.type === 'error') { this.error = m.message; return; }
    const by = n => m.dets.filter(d => CLASSES[d.cls] === n);
    this.dets = m.dets; this.stats.ms = m.ms; this._n++;
    const now = performance.now(); if (now - this._t0 >= 1000) { this.stats.fps = Math.round(this._n * 1000 / (now - this._t0)); this._n = 0; this._t0 = now; }
    this.track = this.ball.update(by('tennis_ball'), m.t);
    this.batSnap = this.bat.update(by('cricket_bat'), m.t, this.batsman.latest?.present ? this.batsman.latest.wristMid : null);
    this.wicketSnap = this.wicket.update(by('stump'), by('bail'), m.t);
    this.onFrame?.(m.t);
  }
  async process(video) {
    if (!video.videoWidth) return;
    const t = performance.now() / 1000;
    if (this.pose && (t - this.lastPose) * 1000 >= this.poseEvery) { // ~10 Hz pose
      this.lastPose = t; const t0 = performance.now();
      try { this.batsman.update(this.pose.detect(video, t), t, this.ctx.strikerPt, this.ctx.mapper); } catch (e) { this.error = `Pose: ${e.message}`; }
      this.stats.poseMs = performance.now() - t0;
    }
    if (!this.ready || this.busy || performance.now() - this.lastInfer < this.inferEvery) return;
    this.lastInfer = performance.now();
    this.busy = true; const bmp = await createImageBitmap(video);
    this.worker.postMessage({ type: 'frame', bitmap: bmp, t }, [bmp]);
  }
  newDelivery() { this.ball.reset(); this.bat.reset(); this.wicket.resetLatch(); }
  dispose() { this.worker?.terminate(); this.worker = null; this.pose?.dispose(); this.pose = null; this.ready = false; this.busy = false; }
}
