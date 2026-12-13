// Owns the MediaStream. Constraints are REQUESTS: we always read back track.getSettings()
// and getCapabilities() and expose what the device actually delivers.
export class CameraManager {
  constructor() { this.stream = null; this.listeners = new Set(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(e) { this.listeners.forEach(fn => fn(e)); }

  async listCameras() {
    const d = await navigator.mediaDevices.enumerateDevices(); // labels only after permission
    return d.filter(x => x.kind === 'videoinput');
  }

  async start({ deviceId, facingMode = 'environment' } = {}) {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unsupported', 'Camera API unavailable. Use HTTPS (or localhost) and a modern browser.');
    const video = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } };
    if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = { ideal: facingMode };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    } catch (err) {
      const map = { NotAllowedError: ['denied', 'Camera permission was denied. Allow camera access in the browser settings, then retry.'],
        NotFoundError: ['notfound', 'No camera found on this device.'], NotReadableError: ['busy', 'The camera is in use by another app.'],
        OverconstrainedError: ['overconstrained', 'The selected camera cannot satisfy the request.'] };
      const [code, msg] = map[err.name] ?? ['unknown', err.message];
      throw new CameraError(code, msg);
    }
    const track = this.stream.getVideoTracks()[0];
    track.addEventListener('ended', () => this.emit({ type: 'disconnected' }));
    return this.info();
  }

  info() {
    const t = this.stream?.getVideoTracks()[0]; if (!t) return null;
    const s = t.getSettings(), c = t.getCapabilities?.() ?? {};
    return { label: t.label, deviceId: s.deviceId, width: s.width, height: s.height, frameRate: s.frameRate,
      facingMode: s.facingMode, maxFrameRate: c.frameRate?.max, maxWidth: c.width?.max, maxHeight: c.height?.max };
  }

  stop() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
}
export class CameraError extends Error { constructor(code, message) { super(message); this.code = code; } }

/** Counts frames actually presented by the <video> element (not requested fps). */
export function monitorVideoFps(video, onFps) {
  let frames = 0, last = performance.now(), stop = false;
  const tick = () => {
    if (stop) return; frames++;
    const now = performance.now();
    if (now - last >= 1000) { onFps(Math.round((frames * 1000) / (now - last))); frames = 0; last = now; }
    schedule();
  };
  const schedule = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  schedule();
  return () => { stop = true; };
}
