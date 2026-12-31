import { useEffect, useRef, useState, useCallback } from 'react';
import { CameraManager, monitorVideoFps } from '../camera/CameraManager.js';

/** Video + aligned overlay canvas. `draw(ctx, rect)` receives the on-screen rectangle that the
 *  video content occupies (object-fit: contain), so overlays stay aligned on resize/rotation.
 *  Points are exchanged with the parent as NORMALISED video coordinates (0..1). */
export default function CameraView({ draw, onTap, onInfo, onVideo, onFps, deviceId, children }) {
  const videoRef = useRef(), canvasRef = useRef(), camRef = useRef(new CameraManager());
  const rectRef = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const drawRef = useRef(draw); drawRef.current = draw;
  const [status, setStatus] = useState('starting'); // starting | live | error | disconnected
  const [error, setError] = useState(''); const [fps, setFps] = useState(0); const [info, setInfo] = useState(null);

  const start = useCallback(async () => {
    setStatus('starting'); setError('');
    try {
      const i = await camRef.current.start({ deviceId });
      const v = videoRef.current; onVideo?.(v); v.srcObject = camRef.current.stream; await v.play();
      setInfo(i); onInfo?.(i); setStatus('live');
    } catch (e) { setError(e.message); setStatus('error'); }
  }, [deviceId]);

  useEffect(() => {
    const cam = camRef.current; const off = cam.on(e => e.type === 'disconnected' && setStatus('disconnected'));
    start(); return () => { off(); cam.stop(); };
  }, [start]);

  useEffect(() => { if (status !== 'live') return; return monitorVideoFps(videoRef.current, n => { setFps(n); onFps?.(n); }); }, [status]);

  useEffect(() => { // redraw loop, tied to display refresh, independent of any future CV worker
    let raf; const loop = () => {
      const v = videoRef.current, c = canvasRef.current;
      if (v && c && v.videoWidth) {
        const cw = c.clientWidth, ch = c.clientHeight, dpr = window.devicePixelRatio || 1;
        if (c.width !== cw * dpr || c.height !== ch * dpr) { c.width = cw * dpr; c.height = ch * dpr; }
        const s = Math.min(cw / v.videoWidth, ch / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s;
        const rect = { x: (cw - w) / 2, y: (ch - h) / 2, w, h }; rectRef.current = rect;
        const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
        drawRef.current?.(ctx, rect);
      }
      raf = requestAnimationFrame(loop);
    }; loop(); return () => cancelAnimationFrame(raf);
  }, []);

  const handleTap = e => {
    if (!onTap) return; const r = rectRef.current, b = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - b.left - r.x) / r.w, y = (e.clientY - b.top - r.y) / r.h;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onTap({ x, y });
  };

  return (
    <div className="camview">
      <video ref={videoRef} playsInline muted autoPlay />
      <canvas ref={canvasRef} onPointerDown={handleTap} />
      <div className="camstat">
        <span className={`dot ${status}`} />{status === 'live' ? 'Camera live' : status === 'disconnected' ? 'Camera disconnected' : status === 'error' ? 'Camera error' : 'Starting camera'}
        {info && <span> · {info.width}×{info.height} · video {fps} fps{info.frameRate ? ` (device reports ${Math.round(info.frameRate)})` : ''}</span>}
      </div>
      {(status === 'error' || status === 'disconnected') && (
        <div className="camerr"><p>{status === 'error' ? error : 'The camera stream stopped. Check the connection or whether another app took the camera.'}</p><button onClick={start}>Retry camera</button></div>
      )}
      {children}
    </div>
  );
}
