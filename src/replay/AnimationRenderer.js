import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { classifyMargin } from '../rules/CreaseAnalysis.js';
import { sampleAt } from './EventTimeline.js';
/** Draws an ESTIMATED reconstruction from saved tracking data at time T. Solid markers = real
 *  samples; hollow = interpolated between samples. Never camera footage. */
const COL = { inside: '#7ee0a5', outside: '#ff6b5a', uncertain: '#ffb347' };
const FEET = ['lAnkle', 'lHeel', 'lToe', 'rAnkle', 'rHeel', 'rToe'];

export function drawReconstruction(ctx, W, H, inc, T) {
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#101a15'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffb347'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText('ESTIMATED RECONSTRUCTION: not camera footage', 12, 20);
  ctx.fillStyle = '#8fa096'; ctx.font = '12px system-ui'; ctx.fillText(`t = ${(T - inc.t >= 0 ? '+' : '') + (T - inc.t).toFixed(2)} s from incident`, 12, 38);
  const a = inc.analysis, g = inc.ground;
  if (a.type === 'above-waist-no-ball') return drawHeight(ctx, W, H, inc, T);
  const wide = a.type === 'wide', mapper = new CoordinateMapper(g);
  const half = wide ? Math.max(g.wideLeft, g.wideRight) + g.pitchWidth * 0.4 : g.pitchWidth * 0.9;
  const x0 = -half, x1 = half, y0 = wide ? -1 : -g.strikerCrease * 0.6, y1 = wide ? g.pitchLength : g.strikerCrease * 3, m = 24, top = 50;
  const s = Math.min((W - 2 * m) / (x1 - x0), (H - top - m) / (y1 - y0)), ox = (W - (x1 - x0) * s) / 2;
  const P = (x, y) => [ox + (x - x0) * s, H - m - (y - y0) * s];
  const line = (A, B, col, w = 2, dash = []) => { const [ax, ay] = P(...A), [bx, by] = P(...B); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); };
  const [px0, py0] = P(-g.pitchWidth / 2, g.pitchLength), [px1, py1] = P(g.pitchWidth / 2, 0); ctx.fillStyle = 'rgba(230,255,61,.06)'; ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
  const r = g.returnCreaseHalfWidth; line([-r, g.strikerCrease], [r, g.strikerCrease], '#e6ff3d', 3); line([-g.wideLeft, y0], [-g.wideLeft, y1], '#ff6b5a', 2, [8, 6]); line([g.wideRight, y0], [g.wideRight, y1], '#ff6b5a', 2, [8, 6]);
  // wicket
  const wk = inc.track.filter(e => e.wicket && e.t <= T).at(-1)?.wicket?.state, broken = a.wicketBreakT != null && T >= a.wicketBreakT;
  const wcol = broken ? '#ff6b5a' : wk === 'possible-bail-movement' ? '#ffb347' : '#fff';
  for (const dx of [-g.stumpSpacing, 0, g.stumpSpacing]) { const [x, y] = P(dx, 0); ctx.fillStyle = wcol; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#8fa096'; ctx.font = '11px system-ui'; ctx.fillText("striker's stumps", P(g.stumpSpacing * 2, 0)[0], P(0, 0)[1] + 4); ctx.fillText('popping crease', P(r, g.strikerCrease)[0] + 6, P(r, g.strikerCrease)[1] + 4);
  if (broken) { ctx.fillStyle = '#ff6b5a'; ctx.font = '700 12px system-ui'; ctx.fillText('WICKET BROKEN (estimated onset)', P(-half, -g.strikerCrease * 0.3)[0], P(0, 0)[1] + 22); }
  const dot = (x, y, col, interp, r2 = 6) => { ctx.beginPath(); ctx.arc(x, y, r2, 0, 7); if (interp) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = col; ctx.fill(); } };
  if (wide) {
    const pts = (a.path ?? []).map((p, i) => ({ ...p, t: a.pathT[i] })), vis = pts.filter(p => p.t <= T);
    ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 3; ctx.beginPath(); vis.forEach((p, i) => { const [x, y] = P(p.x, p.y); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    if (a.bounce) { const [x, y] = P(a.bounce.g.x, a.bounce.g.y); dot(x, y, '#fff', false, 5); ctx.fillStyle = '#fff'; ctx.font = '11px system-ui'; ctx.fillText('bounce', x + 8, y); }
    if (pts.length && T >= pts.at(-1).t) { const l = pts.at(-1), [lx, ly] = P(l.x, l.y), [ex, ey] = P(a.xAtRef, a.refY); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#8fd3ff'; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      const [u0] = P(a.xAtRef - a.uncertainty, 0), [u1] = P(a.xAtRef + a.uncertainty, 0); ctx.fillStyle = 'rgba(143,211,255,.3)'; ctx.fillRect(u0, ey - 6, u1 - u0, 12); dot(ex, ey, '#8fd3ff', true); ctx.fillStyle = '#fff'; ctx.fillText(`est. ${a.xAtRef.toFixed(1)} ± ${a.uncertainty.toFixed(1)} ${g.unit}`, ex + 10, ey - 10); }
    return;
  }
  for (const [tt, ghost] of [[a.wicketBreakT, true], [T, false]]) { if (tt == null) continue;
    for (const n of FEET) { const v = sampleAt(inc.track, tt, e => e.body?.feet[n]?.g); if (!v) continue; const [x, y] = P(v.x, v.y), col = COL[classifyMargin(v.y, g.strikerCrease, g.pitchWidth * 0.04)];
      if (ghost) { ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.stroke(); ctx.setLineDash([]); } else dot(x, y, col, v.interpolated, 5); } }
  if (a.wicketBreakT != null) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '11px system-ui'; ctx.fillText('dashed rings = positions at wicket-break onset', 12, H - 8); }
  const tip = sampleAt(inc.track, T, e => e.bat?.tip), tg = tip && mapper.ready ? mapper.imageToGround(tip) : null;
  if (tg) { const [x, y] = P(tg.x, tg.y); ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - 6, 12, 12); ctx.fillStyle = '#ffb347'; ctx.font = '11px system-ui'; ctx.fillText('bat tip (est.)', x + 10, y); }
  const b = sampleAt(inc.track, T, e => e.ball), bg = b && mapper.ready ? mapper.imageToGround(b) : null;
  if (bg) { const [x, y] = P(bg.x, bg.y); dot(x, y, '#e6ff3d', true, 5); ctx.fillStyle = '#e6ff3d'; ctx.font = '11px system-ui'; ctx.fillText('ball (rough ground projection)', x + 10, y); }
}

function drawHeight(ctx, W, H, inc, T) {
  const a = inc.analysis, g = inc.ground; if (!a.heightUnits) { ctx.fillStyle = '#fff'; ctx.fillText('No height estimate available', 12, 70); return; }
  const vmax = Math.max(a.waistUnits * 1.6, a.heightUnits.max * 1.2), base = H - 40, top = 60, y = v => base - (v / vmax) * (base - top), cx = W / 2;
  ctx.strokeStyle = '#8fa096'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, base); ctx.lineTo(W - 30, base); ctx.stroke();
  ctx.strokeStyle = '#ffb347'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(30, y(a.waistUnits)); ctx.lineTo(W - 30, y(a.waistUnits)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffb347'; ctx.font = '12px system-ui'; ctx.fillText(`upright waist reference ${a.waistUnits.toFixed(2)} ${g.unit}`, 36, y(a.waistUnits) - 6);
  const reached = T >= a.tCross, col = a.result === 'possible-no-ball' ? '#ff6b5a' : a.result === 'legal' ? '#7ee0a5' : '#ffb347', f = Math.min(1, Math.max(0, (T - inc.tStart) / Math.max(0.01, a.tCross - inc.tStart)));
  if (!reached) { ctx.fillStyle = '#e6ff3d'; ctx.beginPath(); ctx.arc(40 + f * (cx - 40), y(a.heightUnits.mid), 7, 0, 7); ctx.fill(); ctx.fillStyle = '#8fa096'; ctx.fillText('schematic approach; height shown at the crease crossing', 36, 62); return; }
  ctx.fillStyle = col + '55'; ctx.fillRect(cx - 24, y(a.heightUnits.max), 48, y(a.heightUnits.min) - y(a.heightUnits.max)); ctx.strokeStyle = col; ctx.strokeRect(cx - 24, y(a.heightUnits.max), 48, y(a.heightUnits.min) - y(a.heightUnits.max));
  ctx.fillStyle = '#e6ff3d'; ctx.beginPath(); ctx.arc(cx, y(a.heightUnits.mid), 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(`estimated ball height ${a.heightUnits.min.toFixed(2)} to ${a.heightUnits.max.toFixed(2)} ${g.unit}`, cx + 36, y(a.heightUnits.mid) + 4);
  ctx.fillStyle = col; ctx.font = '700 13px system-ui'; ctx.fillText(a.result === 'possible-no-ball' ? 'ESTIMATE: ABOVE WAIST' : a.result === 'legal' ? 'ESTIMATE: BELOW WAIST' : 'ESTIMATE OVERLAPS WAIST: INCONCLUSIVE', 36, H - 14);
}
