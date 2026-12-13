// MediaPipe Pose landmark helpers + striker tracking (pure logic; runner lives in PoseRunner.js).
export const LM = { nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28, lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32 };
export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [28, 30], [30, 32]];
const vis = p => p?.visibility ?? 0;
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Pick the striker among detected poses: nearest to the striker's crease point when known, else the largest. */
export function selectStriker(poses, strikerPt) {
  let best = null, bs = Infinity;
  for (const lm of poses) {
    const a = vis(lm[LM.lAnkle]) > 0.3 && vis(lm[LM.rAnkle]) > 0.3 ? mid(lm[LM.lAnkle], lm[LM.rAnkle]) : mid(lm[LM.lHip], lm[LM.rHip]);
    const size = Math.abs(lm[LM.nose].y - a.y);
    const score = strikerPt ? Math.hypot(a.x - strikerPt.x, a.y - strikerPt.y) : -size;
    if (score < bs) { bs = score; best = lm; }
  }
  return best;
}

export class BatsmanTracker {
  constructor(o = {}) { this.o = { minVis: 0.5, historyLen: 300, ...o }; this.history = []; this.latest = null; }
  /** @param poses landmark arrays (33 × {x,y,z,visibility}) @param mapper optional CoordinateMapper (feet → ground plane) */
  update(poses, t, strikerPt = null, mapper = null) {
    const lm = poses?.length ? selectStriker(poses, strikerPt) : null;
    if (!lm) { this.latest = { present: false, t }; return this.latest; }
    const ok = i => vis(lm[i]) >= this.o.minVis;
    const wr = [LM.lWrist, LM.rWrist].filter(ok).map(i => lm[i]);
    const wristMid = wr.length === 2 ? mid(wr[0], wr[1]) : wr[0] ?? null;
    const feet = {}; // only landmarks the model is actually confident about
    for (const [k, i] of Object.entries({ lAnkle: LM.lAnkle, rAnkle: LM.rAnkle, lHeel: LM.lHeel, rHeel: LM.rHeel, lToe: LM.lFoot, rToe: LM.rFoot }))
      if (ok(i)) feet[k] = { img: { x: lm[i].x, y: lm[i].y }, ground: mapper?.ready ? mapper.imageToGround(lm[i]) : null, vis: vis(lm[i]) };
    this.latest = { present: true, t, landmarks: lm, wristMid, feet };
    this.history.push({ t, lm: lm.map(p => [p.x, p.y, vis(p)]) }); if (this.history.length > this.o.historyLen) this.history.shift();
    return this.latest;
  }
}
