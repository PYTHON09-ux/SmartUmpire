import { useEffect, useMemo, useRef, useState } from 'react';
import CameraView from '../components/CameraView.jsx';
import { drawGroundOverlay, drawBall, drawPose, drawBat, drawWicket } from '../components/overlay.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { VisionPipeline } from '../vision/VisionPipeline.js';
import { DemoSource } from '../vision/DemoSource.js';
import { dbAll } from '../storage/db.js';
import { wicketRoi, strikerImagePoint } from '../vision/StumpsDetector.js';
import { assessTrack } from '../rules/EvidenceGate.js';

const TOGGLES = [['pitch', 'Pitch'], ['creases', 'Creases'], ['wides', 'Wides'], ['stumps', 'Stumps'], ['ball', 'Ball'], ['body', 'Body'], ['bat', 'Bat'], ['wicket', 'Wicket']];

export default function Live({ ground, go }) {
  const mapper = useMemo(() => new CoordinateMapper(ground), [ground]);
  const [show, setShow] = useState({ pitch: true, creases: true, wides: true, stumps: true, ball: true, body: true, bat: true, wicket: true });
  const [mode, setMode] = useState('off'); // off | model | demo
  const [msg, setMsg] = useState('Detection off'); const [stats, setStats] = useState({});
  const videoEl = useRef(), src = useRef(null);

  const stop = () => { src.current?.dispose(); src.current = null; };
  useEffect(() => stop, []);
  useEffect(() => { src.current?.setContext({ roi: wicketRoi(ground, mapper), strikerPt: strikerImagePoint(ground, mapper), mapper }); }, [mapper, ground, mode]);

  const startModel = async () => {
    stop(); setMsg('Loading model…');
    try {
      const models = await dbAll('models'); const m = models.find(x => x.id === 'ball');
      if (!m) { setMsg('No model installed. Add one in Settings, or try Demo.'); setMode('off'); return; }
      const p = new VisionPipeline(); await p.loadDetector(await m.blob.arrayBuffer());
      const pm = models.find(x => x.id === 'pose'); let poseNote = 'no pose model (Models page)';
      if (pm) { try { poseNote = `pose ${await p.loadPose(await pm.blob.arrayBuffer())}`; } catch (e) { poseNote = `pose failed: ${e.message}`; } }
      src.current = p; setMode('model'); setMsg(`Model: ${m.name} · ${poseNote}`);
    } catch (e) { setMsg(`Model failed to load: ${e.message}`); setMode('off'); }
  };
  const startDemo = () => { stop(); src.current = new DemoSource(); setMode('demo'); setMsg('DEMO SIMULATION: not real detection'); };
  const off = () => { stop(); setMode('off'); setMsg('Detection off'); };

  useEffect(() => { // frame feed + HUD refresh; the worker, not this loop, sets the pace
    if (mode === 'off') return; let raf, last = 0;
    const loop = t => { if (videoEl.current && src.current) src.current.process(videoEl.current);
      if (t - last > 500 && src.current) { last = t; const tr = src.current.track, a = assessTrack(tr.history);
        const sp = src.current; setStats({ wicket: sp.wicketSnap, bat: sp.batSnap?.state, pose: sp.batsmanSnap?.present, poseMs: Math.round(sp.stats.poseMs || 0), fps: src.current.stats.fps, ms: Math.round(src.current.stats.ms), state: tr.state, gate: a, err: src.current.error }); }
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [mode]);

  const draw = (ctx, rect) => {
    drawGroundOverlay(ctx, rect, ground, mapper, show);
    const sc = src.current;
    if (sc && mode === 'model') { if (show.wicket) drawWicket(ctx, rect, sc.wicketSnap); if (show.body) drawPose(ctx, rect, sc.batsmanSnap); if (show.bat) drawBat(ctx, rect, sc.batSnap); }
    if (show.ball && sc) drawBall(ctx, rect, sc.track);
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
          {mode === 'model' && <div className="muted">wicket: <b className={`w-${stats.wicket?.state}`}>{stats.wicket?.state ?? '…'}</b> ({stats.wicket?.hasBaseline ? stats.wicket?.reason : 'no baseline: hold the wicket in view'}) · bat: {stats.bat ?? '…'} · batsman: {stats.pose ? 'tracked' : 'not seen'} · pose {stats.poseMs} ms</div>}
          {stats.err && <div className="warn">{stats.err}</div>}
        </div>
        <div className="bar">
          <button className="ghost" onClick={() => go('home')}>Exit</button>
          {TOGGLES.map(([k, l]) => <button key={k} className={show[k] ? 'on' : 'ghost'} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}
          <button className={mode === 'model' ? 'on' : 'ghost'} onClick={mode === 'model' ? off : startModel}>{mode === 'model' ? 'Stop AI' : 'Start AI'}</button>
          {mode === 'model' && <><button className="ghost" onClick={() => { const ok = src.current.wicket.captureBaseline(); setMsg(ok ? 'Wicket baseline set' : 'Baseline needs all 3 stumps and 2 bails visible'); }}>Set wicket</button><button className="ghost" onClick={() => src.current.newDelivery()}>New delivery</button></>}
          <button className={mode === 'demo' ? 'on' : 'ghost'} onClick={mode === 'demo' ? off : startDemo}>Demo</button>
          <button className="ghost" onClick={() => go('calibrate')}>Recalibrate</button>
          <button className="ghost" onClick={fs}>Full screen</button>
        </div>
      </CameraView>
    </div>
  );
}
