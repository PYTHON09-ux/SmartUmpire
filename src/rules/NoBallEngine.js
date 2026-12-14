import { measured, findBounce, crossX } from './trajectory.js';
import { assessTrack } from './EvidenceGate.js';

/** Upright waist reference in GROUND UNITS from the hip/ankle pixel height of an upright batsman.
 *  Needs an upright pose; rejects crouched/leaning poses. */
export function captureUpright(body, ground, mapper, aspect = 16 / 9) {
  if (!body?.hip || !body.ankle || !body.shoulder) return { ok: false, reason: 'Hip, ankle and shoulder must all be visible' };
  const torso = Math.abs(body.hip.y - body.shoulder.y) / aspect, lean = Math.abs(body.shoulder.x - body.hip.x);
  if (lean > torso * 0.25) return { ok: false, reason: 'Stand upright, facing side-on, then capture again' };
  const f = body.feet.lAnkle?.g ?? body.feet.rAnkle?.g; if (!f) return { ok: false, reason: 'Calibrate the camera so feet map to the ground' };
  const hPx = (body.ankle.y - body.hip.y) / aspect, s = pxPerUnit(mapper, f.x, f.y);
  return hPx > 0 && s ? { ok: true, waistUnits: hPx / s, at: { x: f.x, y: f.y } } : { ok: false, reason: 'Could not measure waist height' };
}
/** Horizontal image magnification (normalised-x per ground unit) along the pitch at lateral position x. */
export function pxPerUnit(mapper, x, y) { const a = mapper.groundToImage({ x, y: y - 0.5 }), b = mapper.groundToImage({ x, y: y + 0.5 }); return a && b ? Math.abs(a.x - b.x) : 0; }

/**
 * Above-waist full toss from ONE camera. Valid only when the camera looks roughly side-on
 * (pitch runs mostly left-right in the image). Ball depth is unknown, so height is computed for a
 * range of lateral positions around the batsman and returned as an INTERVAL. The verdict is only
 * 'possible-no-ball' / 'legal' when the whole interval is on one side of the waist reference.
 */
export function analyseNoBall({ ballHistory, entries, ground, mapper, upright, opts }) {
  const c = { aspect: 16 / 9, depthTolUnits: ground.pitchWidth * 0.15, margin: 0.05, waistFactor: 1, maxGap: 0.12, ...opts }, out = { type: 'above-waist-no-ball', observed: [], inferred: [], assumptions: ['Ball is assumed to pass within the lateral range shown, near the batsman', 'Camera roughly level; vertical and horizontal pixel scale equal', 'Waist = hip landmark height x waistFactor'] };
  const fail = r => ({ ...out, result: 'inconclusive', suggestion: 'inconclusive', confidence: 0, inferred: [r] });
  if (!mapper?.ready) return fail('Camera is not calibrated');
  if (!upright?.waistUnits) return fail('No upright waist reference captured for this batsman');
  const g0 = mapper.groundToImage({ x: 0, y: 0 }), gL = mapper.groundToImage({ x: 0, y: ground.pitchLength });
  if (Math.abs(gL.x - g0.x) < Math.abs(gL.y - g0.y) * c.aspect * 0.8) return fail('Camera is too end-on for a reliable crossing estimate; use a side-on view');
  const pts = measured(ballHistory), gate = assessTrack(ballHistory); if (!gate.ok) return fail(`Insufficient ball evidence: ${gate.reason}`);
  const dir = Math.sign(g0.x - gL.x); if (Math.sign(pts.at(-1).x - pts[0].x) !== dir) return fail('Ball did not travel from the bowler\'s end towards the striker');
  const feetG = entries.filter(e => e.body).map(e => e.body.feet.lAnkle?.g ?? e.body.feet.rAnkle?.g).filter(Boolean), xb = feetG.length ? feetG.map(p => p.x).sort((a, b) => a - b)[feetG.length >> 1] : 0;
  const cx = crossX(pts, mapper.groundToImage({ x: xb, y: ground.strikerCrease }).x, c.maxGap);
  if (!cx) return fail('Ball never reached the striker\'s crease in the tracked frames'); if (cx.gap) return fail(`Tracking gap of ${cx.gap.toFixed(2)}s at the crease`);
  const bi = findBounce(pts.filter(p => p.t < cx.t)); if (bi >= 0) return { ...out, result: 'not-full-toss', suggestion: 'legal', confidence: gate.confidence, tCross: cx.t, observed: ['Ball bounced before reaching the striker (detected from trajectory)'], inferred: ['Not a full toss, so the above-waist rule does not apply'] };
  const hs = [];
  for (let k = -2; k <= 2; k++) {
    const xh = xb + k * c.depthTolUnits / 2, cp = mapper.groundToImage({ x: xh, y: ground.strikerCrease }), q = crossX(pts, cp.x, c.maxGap); if (!q || q.gap) continue;
    hs.push(((cp.y - q.y) / c.aspect) / pxPerUnit(mapper, xh, ground.strikerCrease));
  }
  if (hs.length < 3) return fail('Height could not be estimated across the lateral range');
  const min = Math.min(...hs), max = Math.max(...hs), waist = upright.waistUnits * c.waistFactor, hi = waist * (1 + c.margin), lo = waist * (1 - c.margin);
  const result = min > hi ? 'possible-no-ball' : max < lo ? 'legal' : 'inconclusive';
  const unc = Math.min(1, (max - min) / Math.max(max, 1e-6));
  return { ...out, result, suggestion: result === 'possible-no-ball' ? 'possible-no-ball' : result === 'legal' ? 'legal' : 'inconclusive', tCross: cx.t, xb,
    heightUnits: { min, max, mid: (min + max) / 2 }, waistUnits: waist, confidence: gate.confidence * (1 - unc),
    observed: [`Ball tracked across ${pts.length} real detections, crossing the crease line at t=${cx.t.toFixed(2)}s`, 'No bounce seen before the crease'],
    inferred: [`Estimated ball height ${min.toFixed(2)} to ${max.toFixed(2)} ${ground.unit} vs waist reference ${waist.toFixed(2)} ${ground.unit}`, result === 'inconclusive' ? 'Interval overlaps the waist reference' : 'Whole interval is on one side of the waist reference'] };
}
