import { groundLines } from '../ground/GroundConfig.js';
import { BONES } from '../vision/BatsmanDetector.js';
const px = (rect, p) => ({ x: rect.x + p.x * rect.w, y: rect.y + p.y * rect.h });

export function drawGroundOverlay(ctx, rect, ground, mapper, show) {
  if (!mapper.ready) return;
  const corners = ground.calibration.imagePoints.map(p => px(rect, p));
  if (show.pitch) { ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fillStyle = 'rgba(230,255,61,.07)'; ctx.fill(); }
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const l of groundLines(ground)) {
    const group = l.id.startsWith('wide') ? 'wides' : l.id.startsWith('stumps') ? 'stumps' : 'creases';
    if (!show[group]) continue;
    const [a, b] = l.pts.map(p => px(rect, mapper.groundToImage(p)));
    ctx.strokeStyle = l.color; ctx.setLineDash(group === 'wides' ? [10, 8] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.setLineDash([]);
}

export function drawMarkers(ctx, rect, pts, labels) {
  pts.forEach((p, i) => {
    const q = px(rect, p); ctx.fillStyle = '#e6ff3d'; ctx.strokeStyle = '#0e1411'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(q.x, q.y, 11, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0e1411'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(i + 1, q.x, q.y + 4);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(labels[i], q.x + 16, q.y + 4);
  });
}

/** Ball overlay. Solid = real detection, hollow dashed = Kalman prediction (not a detection). */
export function drawBall(ctx, rect, track) {
  const h = track.history; if (!h.length) return;
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 1; i < h.length; i++) {
    const a = px(rect, h[i - 1]), b = px(rect, h[i]), age = 1 - (h.length - i) / h.length;
    ctx.strokeStyle = h[i].measured ? `rgba(230,255,61,${0.15 + 0.85 * age})` : `rgba(143,211,255,${0.15 + 0.6 * age})`;
    ctx.setLineDash(h[i].measured ? [] : [4, 6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.setLineDash([]);
  const last = h[h.length - 1], q = px(rect, last), r = Math.max(10, track.size.w * rect.w * 0.9);
  ctx.lineWidth = 3; ctx.strokeStyle = last.measured ? '#e6ff3d' : '#8fd3ff'; ctx.setLineDash(last.measured ? [] : [5, 5]);
  ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#fff'; ctx.font = '600 12px system-ui'; ctx.fillText(last.measured ? `ball #${track.id}${last.conf != null ? ' ' + last.conf.toFixed(2) : ''}` : `ball #${track.id} predicted`, q.x + r + 6, q.y + 4);
}

export function drawPose(ctx, rect, b) {
  if (!b?.present) return; const lm = b.landmarks, ok = i => (lm[i].visibility ?? 0) >= 0.5;
  ctx.strokeStyle = '#7ee0a5'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const [i, j] of BONES) if (ok(i) && ok(j)) { const a = px(rect, lm[i]), c = px(rect, lm[j]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); }
  ctx.fillStyle = '#fff'; for (const f of Object.values(b.feet)) { const q = px(rect, f.img); ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, 7); ctx.fill(); }
}
export function drawBat(ctx, rect, bat) {
  const h = bat?.history; if (!h?.length) return; const l = h[h.length - 1]; if (!l.measured) return;
  const c = px(rect, l), w = bat.size.w * rect.w, hh = bat.size.h * rect.h;
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3; ctx.strokeRect(c.x - w / 2, c.y - hh / 2, w, hh);
  if (bat.tip) { const q = px(rect, bat.tip); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(q.x, q.y, 8, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ffb347'; ctx.font = '600 11px system-ui'; ctx.fillText('tip (est.)', q.x + 12, q.y + 4); }
}
const WCOL = { intact: '#7ee0a5', 'possible-bail-movement': '#ffb347', broken: '#ff6b5a', uncertain: '#9aa8a0' };
export function drawWicket(ctx, rect, w) {
  if (!w) return; const col = WCOL[w.state];
  if (w.roi) { const a = px(rect, { x: w.roi.x0, y: w.roi.y0 }), b = px(rect, { x: w.roi.x1, y: w.roi.y1 }); ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.setLineDash([]); }
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  for (const d of [...w.stumps, ...w.bails]) { const c = px(rect, d); ctx.strokeRect(c.x - d.w * rect.w / 2, c.y - d.h * rect.h / 2, d.w * rect.w, d.h * rect.h); }
}
