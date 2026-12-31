import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
export function QR({ text }) {
  const ref = useRef(), [err, setErr] = useState('');
  useEffect(() => { text && QRCode.toCanvas(ref.current, text, { errorCorrectionLevel: 'L', margin: 2, width: 320, color: { dark: '#0b1411', light: '#f4f6ef' } }).then(() => setErr('')).catch(() => setErr('Code too long for a QR image. Use the copy button instead.')); }, [text]);
  return <div className="qr"><canvas ref={ref} />{err && <p className="warn">{err}</p>}</div>;
}
/** Reads a QR code with the device camera. */
export function Scanner({ onCode, onClose }) {
  const v = useRef(), [msg, setMsg] = useState('Starting camera…');
  useEffect(() => {
    let stream, timer, stop = false, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(s => { stream = s; v.current.srcObject = s; v.current.play(); setMsg('Point at the code'); const tick = () => {
      if (stop) return; if (v.current.videoWidth) { c.width = v.current.videoWidth; c.height = v.current.videoHeight; x.drawImage(v.current, 0, 0); const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (r?.data) { onCode(r.data); return; } }
      timer = setTimeout(tick, 200); }; tick(); }).catch(e => setMsg(`Camera unavailable: ${e.message}`));
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  return <div className="scanner"><video ref={v} playsInline muted /><p>{msg}</p><button className="ghost" onClick={onClose}>Cancel</button></div>;
}
