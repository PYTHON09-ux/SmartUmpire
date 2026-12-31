import { measured, findBounce } from './trajectory.js';
/**
 * Ball speed from ONE side-on camera. Image x is converted to distance along the pitch by inverting
 * the ground homography on a line at the batsman's lateral position, then a straight line is fitted
 * to distance vs time; the slope is the speed. Depth is unknown, so this is repeated for a range of
 * lateral positions and the speed is reported as an INTERVAL. If the interval is too wide the
 * result is 'inconclusive'. Definition: average speed over the tracked flight BEFORE the bounce
 * (the ball slows in the air and loses speed at the bounce, so this is below release speed).
 * Assumes a roughly level camera, the ball flying within the lateral range given, and accurate frame timestamps.
 */
const M = { feet: 0.3048, inches: 0.0254, metres: 1 };
function distanceAlongPitch(H, xh, xImg) { // exact inverse of the projective mapping along the line x = xh
  const den = xImg * H[7] - H[1]; return Math.abs(den) < 1e-12 ? null : (H[0] * xh + H[2] - xImg * (H[6] * xh + H[8])) / den;
}
function fit(ts, ys) {
  const n = ts.length, mt = ts.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0; ts.forEach((t, i) => { sxx += (t - mt) ** 2; sxy += (t - mt) * (ys[i] - my); });
  const slope = sxy / sxx, a = my - slope * mt; let rss = 0; ts.forEach((t, i) => { rss += (ys[i] - a - slope * t) ** 2; });
  return { slope, se: Math.sqrt(rss / Math.max(1, n - 2) / sxx) };
}
export function analyseSpeed({ ballHistory, ground, mapper, opts }) {
  const c = { minPoints: 8, minDuration: 0.15, depthTolUnits: ground.pitchWidth * 0.15, lateral: 0, maxRelWidth: 0.2, ...opts };
  const base = { type: 'speed', definition: 'average over the tracked flight before the bounce', assumptions: ['Roughly level camera, side-on view', 'Ball flies within the lateral range assumed', 'Frame timestamps are accurate'] };
  const bad = reason => ({ ...base, result: 'inconclusive', reason, kmh: null });
  if (!mapper?.ready) return bad('Camera is not calibrated');
  const all = measured(ballHistory), bi = findBounce(all), pre = bi > 0 ? all.slice(0, bi + 1) : all, pts = pre.length >= c.minPoints ? pre : all;
  if (pts.length < c.minPoints) return bad(`Only ${pts.length} real ball detections (need ${c.minPoints})`);
  const dur = pts.at(-1).t - pts[0].t; if (dur < c.minDuration) return bad('Tracked flight too short');
  const ts = pts.map(p => p.t), unit = M[ground.unit] ?? 1, speeds = [];
  for (let k = -2; k <= 2; k++) {
    const xh = c.lateral + k * c.depthTolUnits / 2, ys = pts.map(p => distanceAlongPitch(mapper.H, xh, p.x)); if (ys.some(v => v == null)) continue;
    const f = fit(ts, ys); speeds.push({ v: f.slope, se: f.se, k });
  }
  if (speeds.length < 3) return bad('Could not convert positions to pitch distance');
  const mid = speeds.find(s => s.k === 0) ?? speeds[0];
  if (mid.v >= 0) return bad('Ball is not moving towards the striker');
  const kmh = v => Math.abs(v) * unit * 3.6, lo = Math.min(...speeds.map(s => kmh(s.v) - 2 * s.se * unit * 3.6)), hi = Math.max(...speeds.map(s => kmh(s.v) + 2 * s.se * unit * 3.6)), m = kmh(mid.v);
  const rel = (hi - lo) / m, out = { ...base, n: pts.length, tStart: pts[0].t, tEnd: pts.at(-1).t, kmh: { min: Math.max(0, lo), max: hi, mid: m }, usedBounce: bi > 0 && pre.length >= c.minPoints };
  return rel > c.maxRelWidth ? { ...out, result: 'inconclusive', reason: `Speed range too wide (±${Math.round(rel * 50)}%)` } : { ...out, result: 'ok', reason: 'Sufficient evidence' };
}
/** Compare app speeds with radar/gate readings: [{app, ref}] -> mean absolute % error and bias. */
export function compareSpeeds(pairs) {
  const p = pairs.filter(x => x.app > 0 && x.ref > 0); if (!p.length) return null;
  const e = p.map(x => (x.app - x.ref) / x.ref * 100);
  return { n: p.length, meanAbsPct: e.reduce((a, b) => a + Math.abs(b), 0) / p.length, biasPct: e.reduce((a, b) => a + b, 0) / p.length, worstAbsPct: Math.max(...e.map(Math.abs)) };
}
