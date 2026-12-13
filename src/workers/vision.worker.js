// Runs ONNX inference off the main thread. Real inference only: no model => no detections.
import * as ort from 'onnxruntime-web';
import { letterbox, decodeYolo } from '../vision/yolo.js';
ort.env.wasm.wasmPaths = '/ort/'; ort.env.wasm.numThreads = 1; // threads need cross-origin isolation (not available on static hosts)
let session, size = 640, canvas, ctx, input, nc = 6;

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      session = await ort.InferenceSession.create(m.buffer, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      const shape = session.inputMetadata?.[session.inputNames[0]]?.shape;
      size = typeof shape?.[2] === 'number' ? shape[2] : 640; nc = m.numClasses;
      canvas = new OffscreenCanvas(size, size); ctx = canvas.getContext('2d', { willReadFrequently: true });
      input = new Float32Array(3 * size * size);
      postMessage({ type: 'ready', size });
    } else if (m.type === 'frame') {
      const t0 = performance.now(), bmp = m.bitmap, lb = letterbox(bmp.width, bmp.height, size);
      ctx.fillStyle = 'rgb(114,114,114)'; ctx.fillRect(0, 0, size, size);
      ctx.drawImage(bmp, lb.padX, lb.padY, bmp.width * lb.scale, bmp.height * lb.scale); bmp.close();
      const px = ctx.getImageData(0, 0, size, size).data, plane = size * size;
      for (let i = 0; i < plane; i++) { input[i] = px[i * 4] / 255; input[plane + i] = px[i * 4 + 1] / 255; input[2 * plane + i] = px[i * 4 + 2] / 255; }
      const res = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size]) });
      const o = res[session.outputNames[0]];
      postMessage({ type: 'result', t: m.t, ms: performance.now() - t0, dets: decodeYolo(o.data, o.dims, lb, { numClasses: nc }) });
    }
  } catch (e) { postMessage({ type: 'error', message: String(e?.message ?? e) }); }
};
