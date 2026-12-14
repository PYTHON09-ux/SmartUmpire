import { measured, findBounce } from './trajectory.js';
import { assessTrack } from './EvidenceGate.js';
/**
 * Wide from ONE camera, using the post-bounce path: right after the bounce the ball is near the
 * ground, so the ground homography is roughly valid. Fit that path, extrapolate to the reference
 * line, compare with the CONFIGURED wide lines. Uncertainty combines pixel error and the height
 * the ball has gained; if the margin is smaller than the uncertainty the result is inconclusive.
 * Full tosses (no bounce) are always inconclusive: lateral position is not recoverable.
 */
export function analyseWide({ ballHistory, ground, mapper, opts }) {
  const c = { pxErr: 0.004, window: 0.25, refY: ground.strikerCrease, ...opts }, base = { type: 'wide', observed: [], inferred: [] };
  const fail = r => ({ ...base, result: 'inconclusive', suggestion: 'inconclusive', confidence: 0, inferred: [r] });
  if (!mapper?.ready) return fail('Camera is not calibrated');
  const gate = assessTrack(ballHistory); if (!gate.ok) return fail(`Insufficient ball evidence: ${gate.reason}`);
  const pts = measured(ballHistory), bi = findBounce(pts); if (bi < 0) return fail('No bounce detected (full toss): lateral position cannot be recovered from one camera');
  const post = pts.slice(bi).filter(p => p.t - pts[bi].t <= c.window); if (post.length < 4) return fail('Too few detections just after the bounce');
  const rise = p => Math.max(0, pts[bi].y - p.y), g = post.map(p => mapper.imageToGround(p)), gb = post.map(p => mapper.imageToGround({ x: p.x, y: p.y + rise(p) }));
  const fit = arr => { const n = arr.length, sy = arr.reduce((s, p) => s + p.y, 0), sx = arr.reduce((s, p) => s + p.x, 0), syy = arr.reduce((s, p) => s + p.y * p.y, 0), sxy = arr.reduce((s, p) => s + p.x * p.y, 0), den = n * syy - sy * sy; if (Math.abs(den) < 1e-9) return null; const b = (n * sxy - sx * sy) / den; return { a: (sx - b * sy) / n, b }; };
  const f1 = fit(g), f2 = fit(gb); if (!f1 || !f2) return fail('Degenerate trajectory fit');
  if (g.at(-1).y >= g[0].y) return fail('Ball is not moving towards the striker after the bounce');
  const x1 = f1.a + f1.b * c.refY, x2 = f2.a + f2.b * c.refY, x = (x1 + x2) / 2;
  const e = [[c.pxErr, 0], [0, c.pxErr]].map(([dx, dy]) => { const q = mapper.imageToGround({ x: post[0].x + dx, y: post[0].y + dy }), p = mapper.imageToGround(post[0]); return Math.hypot(q.x - p.x, q.y - p.y); });
  const span = Math.max(Math.abs(g[0].y - g.at(-1).y), 1e-6), extrap = Math.abs(g.at(-1).y - c.refY), unc = Math.abs(x1 - x2) / 2 + Math.max(...e) * (1 + extrap / span);
  const L = -ground.wideLeft, R = ground.wideRight, over = x < L ? L - x : x > R ? x - R : -Math.min(x - L, R - x);
  const result = over > unc ? 'possible-wide' : over < -unc ? 'legal' : 'inconclusive';
  return { ...base, result, suggestion: result === 'possible-wide' ? 'possible-wide' : result, xAtRef: x, uncertainty: unc, margin: over, bounce: { t: pts[bi].t, g: mapper.imageToGround(pts[bi]) }, path: g, pathT: post.map(p => p.t), refY: c.refY, confidence: gate.confidence * Math.max(0, 1 - unc / ground.pitchWidth),
    observed: [`Bounce detected at t=${pts[bi].t.toFixed(2)}s`, `${post.length} real detections after the bounce`],
    inferred: [`Estimated lateral position at the reference line: ${x.toFixed(2)} ± ${unc.toFixed(2)} ${ground.unit} (wide lines at -${ground.wideLeft} / +${ground.wideRight})`] };
}
