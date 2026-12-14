import { useEffect, useMemo, useRef, useState } from 'react';
import CameraView from '../components/CameraView.jsx';
import { drawGroundOverlay, drawBall, drawPose, drawBat, drawWicket } from '../components/overlay.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { VisionPipeline } from '../vision/VisionPipeline.js';
import { DemoSource } from '../vision/DemoSource.js';
import { wicketRoi, strikerImagePoint } from '../vision/StumpsDetector.js';
import { VideoBuffer } from '../replay/VideoBuffer.js';
import { EventManager } from '../match/EventManager.js';
import { makeEntry } from '../replay/EventTimeline.js';
import { captureUpright } from '../rules/NoBallEngine.js';
import { PerfGovernor } from '../perf/PerfGovernor.js';
import { newMatch, saveMatch } from '../match/MatchManager.js';
import { assessTrack } from '../rules/EvidenceGate.js';
import { dbAll } from '../storage/db.js';

const TOGGLES = [['pitch', 'Pitch'], ['creases', 'Creases'], ['wides', 'Wides'], ['stumps', 'Stumps'], ['ball', 'Ball'], ['body', 'Body'], ['bat', 'Bat'], ['wicket', 'Wicket']];

export default function Live({ ground, match, setMatch, go }) {
  const mapper = useMemo(() => new CoordinateMapper(ground), [ground]);
  const [show, setShow] = useState(Object.fromEntries(TOGGLES.map(([k]) => [k, true])));
  const [mode, setMode] = useState('off'); const [msg, setMsg] = useState('Detection off'); const [stats, setStats] = useState({});
  const [alerts, setAlerts] = useState([]); const [rec, setRec] = useState('starting'); const [sel, setSel] = useState({ batter: '', bowler: '' });
  const videoEl = useRef(), src = useRef(null), buf = useRef(null), events = useRef(null), gov = useRef(new PerfGovernor()), cam = useRef({});

  useEffect(() => { if (!match) { const m = newMatch(ground.id); saveMatch(m); setMatch(m); } }, []);
  const aspect = () => (videoEl.current?.videoWidth ? videoEl.current.videoWidth / videoEl.current.videoHeight : 16 / 9);
  const stop = () => { src.current?.dispose(); src.current = null; events.current = null; };
  useEffect(() => () => { stop(); buf.current?.stop(); }, []);
  useEffect(() => { src.current?.setContext?.({ roi: wicketRoi(ground, mapper), strikerPt: strikerImagePoint(ground, mapper), mapper }); events.current?.set({ match, ground, mapper, aspect: aspect(), fps: cam.current.frameRate }); }, [mapper, ground, mode, match]);

  const onCam = info => { cam.current = info; buf.current?.stop(); const b = new VideoBuffer(videoEl.current.srcObject); buf.current = b; setRec(b.start() ? 'recording' : `no recording: ${b.error}`); };
  const startModel = async () => {
    stop(); setMsg('Loading model…');
    try {
      const models = await dbAll('models'), m = models.find(x => x.id === 'ball');
      if (!m) { setMsg('No model installed. Add one on the Models page, or try Demo.'); setMode('off'); return; }
      const p = new VisionPipeline(); await p.loadDetector(await m.blob.arrayBuffer());
      const pm = models.find(x => x.id === 'pose'); let note = 'no pose model';
      if (pm) { try { note = `pose ${await p.loadPose(await pm.blob.arrayBuffer())}`; } catch (e) { note = `pose failed: ${e.message}`; } }
      src.current = p; events.current = new EventManager(p, () => buf.current, inc => setAlerts(a => [inc, ...a.filter(x => x.id !== inc.id)].slice(0, 5)));
      setMode('model'); setMsg(`Model: ${m.name} · ${note}`);
    } catch (e) { setMsg(`Model failed to load: ${e.message}`); setMode('off'); }
  };
  const startDemo = () => { stop(); src.current = new DemoSource(); setMode('demo'); setMsg('DEMO SIMULATION: not real detection'); };
  const off = () => { stop(); setMode('off'); setMsg('Detection off'); };

  useEffect(() => {
    if (mode === 'off') return; let raf, last = 0;
    const loop = t => { const s = src.current; if (videoEl.current && s) s.process(videoEl.current);
      if (s && t - last > 500) { last = t; const d = mode === 'model' ? gov.current.observe(s.stats.ms, s.stats.poseMs) : { level: 0 }; if (mode === 'model') { s.inferEvery = d.inferEvery; s.poseEvery = d.poseEvery; }
        setStats({ wicket: s.wicketSnap, bat: s.batSnap?.state, pose: s.batsmanSnap?.present, poseMs: Math.round(s.stats.poseMs || 0), fps: s.stats.fps, ms: Math.round(s.stats.ms), state: s.track.state, gate: assessTrack(s.track.history), err: s.error, throttle: d.level }); }
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [mode]);

  const draw = (ctx, rect) => {
    drawGroundOverlay(ctx, rect, ground, mapper, show); const sc = src.current;
    if (sc && mode === 'model') { if (show.wicket) drawWicket(ctx, rect, sc.wicketSnap); if (show.body) drawPose(ctx, rect, sc.batsmanSnap); if (show.bat) drawBat(ctx, rect, sc.batSnap); }
    if (show.ball && sc) drawBall(ctx, rect, sc.track);
  };
  const upright = () => {
    const p = src.current; if (!p?.batsmanSnap?.present) return setMsg('Batsman not tracked. Stand upright in view and try again.');
    const r = captureUpright(makeEntry(performance.now() / 1000, p).body, ground, mapper, aspect());
    if (!r.ok) return setMsg(r.reason); const m = { ...match, uprightRef: { waistUnits: r.waistUnits, capturedAt: Date.now() } }; saveMatch(m); setMatch(m); setMsg(`Upright waist reference saved: ${r.waistUnits.toFixed(2)} ${ground.unit}`);
  };
  const newDelivery = async () => { const d = await (events.current ? events.current.newDelivery(sel) : (async () => { const m = { ...match, deliveries: [...match.deliveries, { no: match.deliveries.length + 1, ...sel, t0: performance.now() / 1000 }] }; await saveMatch(m); setMatch(m); return m.deliveries.at(-1); })()); setMsg(`Delivery ${d.no} started`); setMatch({ ...match }); };
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  const top = alerts[0], nd = match?.deliveries.length ?? 0;
  return (
    <div className="full">
      <CameraView draw={draw} onVideo={v => (videoEl.current = v)} onInfo={onCam}>
        {!mapper.ready && <div className="camerr"><p>This ground is not calibrated yet.</p><button onClick={() => go('calibrate')}>Calibrate</button></div>}
        {mode === 'demo' && <div className="demo">DEMO SIMULATION: this ball is synthetic, not detected</div>}
        {top && <div className="alert"><b>INCIDENT DETECTED</b> {top.type.replaceAll('-', ' ')}: {top.suggestion.replaceAll('-', ' ')} ({Math.round(top.confidence * 100)}%) <button onClick={() => go('review', top.id)}>{top.status === 'recording' ? 'Review (still recording)' : 'Review'}</button></div>}
        <div className="hud">
          <div>{msg} · delivery {nd || '–'} · {rec}</div>
          {mode !== 'off' && <div className="muted">{stats.state ?? '…'} · {stats.fps ?? 0} inf/s · {stats.ms ?? 0} ms{stats.throttle ? ` · throttled L${stats.throttle}` : ''} · evidence: {stats.gate?.ok ? 'sufficient' : `inconclusive (${stats.gate?.reason ?? '…'})`}</div>}
          {mode === 'model' && <div className="muted">wicket: <b className={`w-${stats.wicket?.state}`}>{stats.wicket?.state ?? '…'}</b> ({stats.wicket?.hasBaseline ? stats.wicket?.reason : 'no baseline'}) · bat: {stats.bat ?? '…'} · batsman: {stats.pose ? 'tracked' : 'not seen'} · upright ref: {match?.uprightRef ? 'set' : 'not set'}</div>}
          {stats.err && <div className="warn">{stats.err}</div>}
        </div>
        <div className="bar">
          <button className="ghost" onClick={() => go('home')}>Exit</button>
          {match?.batters.length > 0 && <select value={sel.batter} onChange={e => setSel({ ...sel, batter: e.target.value })}><option value="">Batter</option>{match.batters.map(b => <option key={b}>{b}</option>)}</select>}
          {match?.bowlers.length > 0 && <select value={sel.bowler} onChange={e => setSel({ ...sel, bowler: e.target.value })}><option value="">Bowler</option>{match.bowlers.map(b => <option key={b}>{b}</option>)}</select>}
          <button onClick={newDelivery}>New delivery</button><button className="ghost" onClick={() => events.current?.flag() ?? setMsg('Start AI or Demo first to flag incidents')}>Flag incident</button>
          <button className={mode === 'model' ? 'on' : 'ghost'} onClick={mode === 'model' ? off : startModel}>{mode === 'model' ? 'Stop AI' : 'Start AI'}</button>
          {mode === 'model' && <><button className="ghost" onClick={() => { const ok = src.current.wicket.captureBaseline(); setMsg(ok ? 'Wicket baseline set' : 'Baseline needs all 3 stumps and 2 bails visible'); }}>Set wicket</button><button className="ghost" onClick={upright}>Capture upright</button></>}
          <button className={mode === 'demo' ? 'on' : 'ghost'} onClick={mode === 'demo' ? off : startDemo}>Demo</button>
          {TOGGLES.map(([k, l]) => <button key={k} className={show[k] ? 'on' : 'ghost'} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}
          <button className="ghost" onClick={() => go('calibrate')}>Recalibrate</button><button className="ghost" onClick={fs}>Full screen</button>
        </div>
      </CameraView>
    </div>
  );
}
