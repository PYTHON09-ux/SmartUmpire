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
