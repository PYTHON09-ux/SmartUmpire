import { CLASSES } from '../vision/classes.js';
import { LM } from '../vision/BatsmanDetector.js';
/** Time-stamped tracking log: the data behind reconstruction and rule analysis. Only REAL measured
 *  detections are stored as measured; predictions go in ballPred and are never used as evidence. */
const r4 = v => Math.round(v * 1e4) / 1e4;
const mid = (lm, i, j, minVis) => { const a = lm[i], b = lm[j], ok = p => (p.visibility ?? 0) >= minVis; if (ok(a) && ok(b)) return { x: r4((a.x + b.x) / 2), y: r4((a.y + b.y) / 2) }; const p = ok(a) ? a : ok(b) ? b : null; return p ? { x: r4(p.x), y: r4(p.y) } : null; };

export function makeEntry(t, p, minVis = 0.5) {
  const tr = p.track?.history?.at(-1), bt = p.batSnap?.history?.at(-1), bm = p.batsman?.latest, w = p.wicketSnap;
  const keeper = (p.dets || []).filter(d => CLASSES[d.cls] === 'wicketkeeper').sort((a, b) => b.conf - a.conf)[0];
  let body = null;
  if (bm?.present && t - bm.t < 0.25) {
    const lm = bm.landmarks, feet = {};
    for (const [k, f] of Object.entries(bm.feet)) feet[k] = { x: r4(f.img.x), y: r4(f.img.y), g: f.ground ? { x: r4(f.ground.x), y: r4(f.ground.y) } : null, vis: r4(f.vis) };
    body = { t: bm.t, nose: mid(lm, LM.nose, LM.nose, minVis), hip: mid(lm, LM.lHip, LM.rHip, minVis), shoulder: mid(lm, LM.lShoulder, LM.rShoulder, minVis), ankle: mid(lm, LM.lAnkle, LM.rAnkle, minVis), wrist: bm.wristMid, feet };
  }
  const c = d => ({ x: r4(d.x), y: r4(d.y), w: r4(d.w), h: r4(d.h) });
  return {
    t,
    ball: tr && tr.t >= t - 1e-6 && tr.measured ? { x: r4(tr.x), y: r4(tr.y), conf: tr.conf } : null,
    ballPred: tr && tr.t >= t - 1e-6 && !tr.measured ? { x: r4(tr.x), y: r4(tr.y) } : null,
    bat: bt && bt.t >= t - 1e-6 && bt.measured ? { x: r4(bt.x), y: r4(bt.y), w: r4(p.batSnap.size.w), h: r4(p.batSnap.size.h), tip: bt.tip, conf: bt.conf } : null,
    body, wicket: w ? { state: w.state, stumps: w.stumps.map(c), bails: w.bails.map(c) } : null, keeper: keeper ? { ...c(keeper), conf: keeper.conf } : null
  };
}

export class TrackLog {
  constructor(seconds = 40) { this.seconds = seconds; this.entries = []; }
  push(e) { this.entries.push(e); const cut = e.t - this.seconds; while (this.entries.length && this.entries[0].t < cut) this.entries.shift(); }
  slice(a, b) { return this.entries.filter(e => e.t >= a && e.t <= b); }
}

/** Value of a keyed point at time T by linear interpolation between neighbouring real samples.
 *  Returns {x,y,interpolated,gap} or null if the nearest samples are further apart than maxGap. */
export function sampleAt(entries, T, get, maxGap = 0.2) {
  let a = null, b = null;
  for (const e of entries) { const v = get(e); if (!v) continue; if (e.t <= T) a = { t: e.t, v }; else { b = { t: e.t, v }; break; } }
  if (a && Math.abs(a.t - T) < 1e-6) return { ...a.v, interpolated: false };
  if (a && b && b.t - a.t <= maxGap) { const k = (T - a.t) / (b.t - a.t); return { x: a.v.x + k * (b.v.x - a.v.x), y: a.v.y + k * (b.v.y - a.v.y), interpolated: true }; }
  const n = a && T - a.t <= maxGap / 2 ? a : b && b.t - T <= maxGap / 2 ? b : null;
  return n ? { ...n.v, interpolated: true } : null;
}
