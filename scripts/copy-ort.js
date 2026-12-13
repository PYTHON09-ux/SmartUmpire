// Copies onnxruntime-web wasm runtime into public/ort so it is served locally and cacheable offline.
import fs from 'node:fs';
const src = 'node_modules/onnxruntime-web/dist', dst = 'public/ort';
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src)) if (/^ort-wasm.*\.(wasm|mjs)$/.test(f)) fs.copyFileSync(`${src}/${f}`, `${dst}/${f}`);

// MediaPipe wasm runtime for pose (served locally; cached at runtime after first use).
const mp = 'node_modules/@mediapipe/tasks-vision/wasm', mpd = 'public/mediapipe';
fs.mkdirSync(mpd, { recursive: true });
for (const f of fs.readdirSync(mp)) fs.copyFileSync(`${mp}/${f}`, `${mpd}/${f}`);
