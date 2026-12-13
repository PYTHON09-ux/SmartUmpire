import { useEffect, useMemo, useRef, useState } from 'react';
import CameraView from '../components/CameraView.jsx';
import { drawGroundOverlay, drawBall } from '../components/overlay.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { VisionPipeline } from '../vision/VisionPipeline.js';
import { DemoSource } from '../vision/DemoSource.js';
import { dbAll } from '../storage/db.js';
import { assessTrack } from '../rules/EvidenceGate.js';

const TOGGLES = [['pitch', 'Pitch'], ['creases', 'Creases'], ['wides', 'Wides'], ['stumps', 'Stumps'], ['ball', 'Ball']];

export default function Live({ ground, go }) {
  const mapper = useMemo(() => new CoordinateMapper(ground), [ground]);
  const [show, setShow] = useState({ pitch: true, creases: true, wides: true, stumps: true, ball: true });
  const [mode, setMode] = useState('off'); // off | model | demo
  const [msg, setMsg] = useState('Detection off'); const [stats, setStats] = useState({});
  const videoEl = useRef(), src = useRef(null);

  const stop = () => { src.current?.dispose(); src.current = null; };
  useEffect(() => stop, []);

  const startModel = async () => {
    stop(); setMsg('Loading model…');
    try {
      const models = await dbAll('models'); const m = models.find(x => x.id === 'ball');
      if (!m) { setMsg('No model installed. Add one in Settings, or try Demo.'); setMode('off'); return; }
      const p = new VisionPipeline(); await p.load(await m.blob.arrayBuffer()); src.current = p; setMode('model'); setMsg(`Model: ${m.name}`);
    } catch (e) { setMsg(`Model failed to load: ${e.message}`); setMode('off'); }
  };
  const startDemo = () => { stop(); src.current = new DemoSource(); setMode('demo'); setMsg('DEMO SIMULATION: not real detection'); };
  const off = () => { stop(); setMode('off'); setMsg('Detection off'); };

  useEffect(() => { // frame feed + HUD refresh; the worker, not this loop, sets the pace
    if (mode === 'off') return; let raf, last = 0;
    const loop = t => { if (videoEl.current && src.current) src.current.process(videoEl.current);
      if (t - last > 500 && src.current) { last = t; const tr = src.current.track, a = assessTrack(tr.history);
        setStats({ fps: src.current.stats.fps, ms: Math.round(src.current.stats.ms), state: tr.state, gate: a, err: src.current.error }); }
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [mode]);

  const draw = (ctx, rect) => {
    drawGroundOverlay(ctx, rect, ground, mapper, show);
    if (show.ball && src.current) drawBall(ctx, rect, src.current.track);
  };
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  return (
    <div className="full">
      <CameraView draw={draw} onVideo={v => (videoEl.current = v)}>
        {!mapper.ready && <div className="camerr"><p>This ground is not calibrated yet.</p><button onClick={() => go('calibrate')}>Calibrate</button></div>}
        {mode === 'demo' && <div className="demo">DEMO SIMULATION: this ball is synthetic, not detected</div>}
        <div className="hud">
          <div>{msg}</div>
          {mode !== 'off' && <div className="muted">{stats.state ?? '…'} · {stats.fps ?? 0} inf/s · {stats.ms ?? 0} ms · evidence: {stats.gate?.ok ? 'sufficient' : `inconclusive (${stats.gate?.reason ?? '…'})`}</div>}
          {stats.err && <div className="warn">{stats.err}</div>}
        </div>
        <div className="bar">
          <button className="ghost" onClick={() => go('home')}>Exit</button>
          {TOGGLES.map(([k, l]) => <button key={k} className={show[k] ? 'on' : 'ghost'} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}
          <button className={mode === 'model' ? 'on' : 'ghost'} onClick={mode === 'model' ? off : startModel}>{mode === 'model' ? 'Stop AI' : 'Start AI'}</button>
          <button className={mode === 'demo' ? 'on' : 'ghost'} onClick={mode === 'demo' ? off : startDemo}>Demo</button>
          <button className="ghost" onClick={() => go('calibrate')}>Recalibrate</button>
          <button className="ghost" onClick={fs}>Full screen</button>
        </div>
      </CameraView>
    </div>
  );
}
