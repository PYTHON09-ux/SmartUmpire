/**
 * Wicket state monitor for the striker's wicket. States:
 *   intact | possible-bail-movement | broken | uncertain
 * It compares live stump/bail detections with a BASELINE captured while the wicket stood.
 * Displacements are measured in units of the stump span (outer stump centre to outer stump centre),
 * so thresholds do not depend on camera distance. Thresholds are starting values that MUST be tuned
 * on real footage. `broken` is latched until resetLatch(). The recorded break time is the ONSET of
 * the movement (first deviating frame), because that is the moment a run-out/stumping check needs.
 */
export class WicketMonitor {
  constructor(o = {}) {
    this.o = { minConf: 0.4, roi: null, expectedStumps: 3, expectedBails: 2, possibleThr: 0.08, brokenThr: 0.25, sustain: 3, occlusionFrames: 4, missingBailFrames: 8, autoBaselineFrames: 15, ...o };
    this.baseline = null; this.resetLatch(); this.autoRun = []; this.cur = { stumps: [], bails: [] };
  }
  resetLatch() { this.state = this.baseline ? 'intact' : 'uncertain'; this.reason = this.baseline ? 'Wicket standing' : 'No baseline yet'; this.occl = 0; this.intactRun = 0; this.possRun = 0; this.brokenRun = 0; this.missBail = 0; this.onsetT = null; this.events = []; this.recent = []; }
  clearBaseline() { this.baseline = null; this.autoRun = []; this.resetLatch(); }
  filter(ds) { const { roi, minConf } = this.o; return ds.filter(d => (d.conf == null || d.conf >= minConf) && (!roi || (d.x >= roi.x0 && d.x <= roi.x1 && d.y >= roi.y0 && d.y <= roi.y1))); }

  /** Manual baseline from the latest frame. Returns false if the wicket isn't fully visible. */
  captureBaseline() { return this.setBaseline(this.cur.stumps, this.cur.bails); }
  setBaseline(s, b) {
    if (s.length !== this.o.expectedStumps || b.length !== this.o.expectedBails) return false;
    const st = [...s].sort((p, q) => p.x - q.x), bl = [...b].sort((p, q) => p.x - q.x), span = st[2].x - st[0].x;
    if (!(span > 0.005)) return false;
    this.baseline = { stumps: st.map(({ x, y }) => ({ x, y })), bails: bl.map(({ x, y }) => ({ x, y })), span };
    this.resetLatch(); return true;
  }
  autoBaseline(s, b) {
    if (s.length !== this.o.expectedStumps || b.length !== this.o.expectedBails) { this.autoRun = []; return; }
    const sig = [...s].sort((p, q) => p.x - q.x), first = this.autoRun[0];
    if (first && sig.some((p, i) => Math.hypot(p.x - first[i].x, p.y - first[i].y) > 0.004)) this.autoRun = [];
    this.autoRun.push(sig.map(({ x, y }) => ({ x, y })));
    if (this.autoRun.length >= this.o.autoBaselineFrames) this.setBaseline(s, b);
  }

  classify(s, b) {
    const bs = this.baseline, span = bs.span;
    if (s.length < 2) return 'occluded';
    const match = (pts, ref) => { const used = new Set(); return ref.map(r => { let bi = -1, bd = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p.x - r.x, p.y - r.y); if (!used.has(i) && d < bd) { bd = d; bi = i; } }); if (bi >= 0) used.add(bi); return bi < 0 ? null : bd / span; }); };
    const sd = match(s, bs.stumps).filter(v => v != null), stumpDisp = sd.length ? Math.max(...sd) : 0;
    const bd = match(b, bs.bails), bailsMissing = bd.filter(v => v == null).length;
    this.missBail = bailsMissing && s.length >= this.o.expectedStumps ? this.missBail + 1 : 0;
    const bailDisp = Math.max(0, ...bd.filter(v => v != null)), { possibleThr: p, brokenThr: k } = this.o;
    let score = Math.max(stumpDisp, bailDisp); if (bailsMissing) score = Math.max(score, (p + k) / 2);
    if (score >= k || this.missBail >= this.o.missingBailFrames) return 'broken';
    return score >= p ? 'possible' : 'intact';
  }

  update(stumpDets, bailDets, t) {
    const s = this.filter(stumpDets), b = this.filter(bailDets); this.cur = { stumps: s, bails: b };
    const cs = [...s, ...b].map(d => d.conf).filter(v => v != null);
    this.recent.push(cs.length ? cs.reduce((x, y) => x + y, 0) / cs.length : null); if (this.recent.length > 10) this.recent.shift();
    if (!this.baseline) { this.autoBaseline(s, b); return this.snapshot(); }
    if (this.state === 'broken') return this.snapshot();
    const lvl = this.classify(s, b);
    if (lvl === 'occluded') { if (++this.occl >= this.o.occlusionFrames) { this.state = 'uncertain'; this.reason = 'Wicket hidden or not detected (occlusion or low confidence)'; } return this.snapshot(); }
    this.occl = 0;
    if (lvl === 'intact') { this.possRun = 0; this.brokenRun = 0; if (++this.intactRun >= 5) { this.onsetT = null; this.state = 'intact'; this.reason = 'Wicket standing'; } }
    else {
      this.intactRun = 0; this.onsetT ??= t;
      if (lvl === 'possible') { this.brokenRun = 0; if (++this.possRun >= 2) { this.state = 'possible-bail-movement'; this.reason = 'Bail or stump moved slightly; not enough to call broken'; } }
      else if (++this.brokenRun >= this.o.sustain) {
        this.state = 'broken'; this.reason = 'Sustained displacement beyond threshold';
        const cf = this.recent.filter(v => v != null);
        this.events.push({ type: 'wicket-broken', t: this.onsetT, confirmedAt: t, confidence: cf.length ? cf.reduce((x, y) => x + y, 0) / cf.length : null });
      }
    }
    return this.snapshot();
  }
  snapshot() { return { state: this.state, reason: this.reason, hasBaseline: !!this.baseline, stumps: this.cur.stumps, bails: this.cur.bails, events: this.events, roi: this.o.roi }; }
}

/** Approximate image region around the striker's stumps, from calibration. Generous on purpose. */
export function wicketRoi(ground, mapper) {
  if (!mapper.ready) return null;
  const s = ground.stumpSpacing, a = mapper.groundToImage({ x: -s * 2, y: 0 }), b = mapper.groundToImage({ x: s * 2, y: 0 });
  const w = Math.abs(b.x - a.x) || 0.05, cx = (a.x + b.x) / 2;
  return { x0: cx - w * 0.75, x1: cx + w * 0.75, y0: a.y - w * 1.6, y1: a.y + w * 0.4 };
}
export const strikerImagePoint = (ground, mapper) => (mapper.ready ? mapper.groundToImage({ x: 0, y: ground.strikerCrease }) : null);
