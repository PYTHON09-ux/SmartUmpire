/** Letterbox geometry for fitting a w×h frame into a size×size model input. */
export function letterbox(w, h, size) {
  const scale = Math.min(size / w, size / h);
  return { scale, padX: (size - w * scale) / 2, padY: (size - h * scale) / 2, srcW: w, srcH: h, size };
}

/** Decode YOLOv8/11 ONNX output [1, 4+nc, N] (cx,cy,w,h in input pixels) into normalised detections. */
export function decodeYolo(data, dims, lb, { confThresh = 0.25, iou = 0.45, numClasses } = {}) {
  const [, rows, n] = dims, nc = numClasses ?? rows - 4, out = [];
  for (let i = 0; i < n; i++) {
    let best = 0, cls = -1;
    for (let c = 0; c < nc; c++) { const s = data[(4 + c) * n + i]; if (s > best) { best = s; cls = c; } }
    if (best < confThresh) continue;
    const cx = (data[i] - lb.padX) / lb.scale, cy = (data[n + i] - lb.padY) / lb.scale, w = data[2 * n + i] / lb.scale, h = data[3 * n + i] / lb.scale;
    out.push({ cls, conf: best, x: cx / lb.srcW, y: cy / lb.srcH, w: w / lb.srcW, h: h / lb.srcH });
  }
  return nms(out, iou);
}
const iouOf = (a, b) => {
  const ax1 = a.x - a.w / 2, ax2 = a.x + a.w / 2, ay1 = a.y - a.h / 2, ay2 = a.y + a.h / 2;
  const bx1 = b.x - b.w / 2, bx2 = b.x + b.w / 2, by1 = b.y - b.h / 2, by2 = b.y + b.h / 2;
  const iw = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1)), ih = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
  const inter = iw * ih; return inter / (a.w * a.h + b.w * b.h - inter || 1);
};
export function nms(dets, thr) {
  const sorted = [...dets].sort((a, b) => b.conf - a.conf), keep = [];
  for (const d of sorted) if (keep.every(k => k.cls !== d.cls || iouOf(k, d) < thr)) keep.push(d);
  return keep;
}
