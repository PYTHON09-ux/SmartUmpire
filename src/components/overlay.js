import { groundLines } from '../ground/GroundConfig.js';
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
