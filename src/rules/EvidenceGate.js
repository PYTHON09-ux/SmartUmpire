/**
 * Evidence gate: decides whether tracking evidence is good enough to even SUGGEST an alert.
 * Anything below the bar returns 'inconclusive'. This is the main reliability safeguard: the
 * system abstains rather than guesses, and the umpire always makes the final call.
 */
export function assessTrack(history, o = {}) {
  const c = { minMeasured: 8, minMeanConf: 0.5, maxGapFrames: 3, ...o };
  const m = history.filter(p => p.measured);
  if (m.length < c.minMeasured) return { ok: false, reason: `Only ${m.length} real detections (need ${c.minMeasured})`, confidence: 0 };
  let gap = 0, maxGap = 0;
  for (const p of history) { gap = p.measured ? 0 : gap + 1; maxGap = Math.max(maxGap, gap); }
  if (maxGap > c.maxGapFrames) return { ok: false, reason: `Tracking gap of ${maxGap} frames`, confidence: 0 };
  const confs = m.map(p => p.conf).filter(v => v != null);
  if (!confs.length) return { ok: false, reason: 'No detector confidence available (demo data?)', confidence: 0 };
  const mean = confs.reduce((a, b) => a + b, 0) / confs.length;
  if (mean < c.minMeanConf) return { ok: false, reason: `Mean confidence ${mean.toFixed(2)} below ${c.minMeanConf}`, confidence: mean };
  return { ok: true, reason: 'Sufficient evidence', confidence: mean * (m.length / history.length) };
}
