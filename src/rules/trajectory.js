/** Shared ball-trajectory helpers (image space, y grows downward). */
export const measured = h => h.filter(p => p.measured);
/** Index of the lowest on-screen point (largest y) that is a real bounce: falls before, rises after, with prominence. */
export function findBounce(pts, prom = 0.01) {
  let best = -1;
  for (let i = 2; i < pts.length - 2; i++) {
    const y = pts[i].y; if (y < pts[i - 1].y || y < pts[i + 1].y) continue;
    const before = y - Math.min(...pts.slice(Math.max(0, i - 5), i).map(p => p.y)), after = y - Math.min(...pts.slice(i + 1, i + 6).map(p => p.y));
    if (before > prom && after > prom && (best < 0 || y > pts[best].y)) best = i;
  }
  return best;
}
/** Time and y where x crosses xc along consecutive measured points; null if samples are too far apart. */
export function crossX(pts, xc, maxGap = 0.12) {
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i];
    if ((a.x - xc) * (b.x - xc) <= 0 && a.x !== b.x) { if (b.t - a.t > maxGap) return { gap: b.t - a.t }; const k = (xc - a.x) / (b.x - a.x); return { t: a.t + k * (b.t - a.t), y: a.y + k * (b.y - a.y), i }; } }
  return null;
}
