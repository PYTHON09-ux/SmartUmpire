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
import { startDelivery } from '../match/DeliveryManager.js';
import { initialOver, applyOutcome, undoLast } from '../delivery/OverManager.js';
import { CameraHost } from '../link/CameraHost.js';
import { useSession } from '../link/session.js';
import { assessTrack } from '../rules/EvidenceGate.js';
import { Scorebug } from './Admin.jsx';
import { dbAll, dbPut } from '../storage/db.js';

const TOGGLES = [['pitch', 'Pitch'], ['creases', 'Creases'], ['wides', 'Wides'], ['stumps', 'Stumps'], ['ball', 'Ball'], ['body', 'Body'], ['bat', 'Bat'], ['wicket', 'Wicket']];
const OUT = [['legal', 'Legal ball'], ['wide', 'Wide'], ['no-ball', 'No-ball'], ['dead', 'Not a delivery']];

export default function Live({ ground, match, setMatch, onGround, go }) {
  const sess = useSession(), mapper = useMemo(() => new CoordinateMapper(ground), [ground]);
  const [show, setShow] = useState(Object.fromEntries(TOGGLES.map(([k]) => [k, true]))), [mode, setMode] = useState('off'), [msg, setMsg] = useState(''), [stats, setStats] = useState({});
  const [alerts, setAlerts] = useState([]), [rec, setRec] = useState('starting'), [sel, setSel] = useState({ batter: '', bowler: '' }), [prop, setProp] = useState(null), [menu, setMenu] = useState(false), [flight, setFlight] = useState(false);
  const videoEl = useRef(), src = useRef(null), buf = useRef(null), events = useRef(null), gov = useRef(new PerfGovernor()), cam = useRef({}), host = useRef(null), vfps = useRef(0), batt = useRef(null);
  const R = useRef({}); R.current = { ground, match, mode, stats, rec, msg, prop, mapper, sel };

  useEffect(() => { if (!match) { const m = newMatch(ground.id); saveMatch(m); setMatch(m); } navigator.getBattery?.().then(b => (batt.current = b)).catch(() => {}); }, []);
  const aspect = () => (videoEl.current?.videoWidth ? videoEl.current.videoWidth / videoEl.current.videoHeight : 16 / 9);
  const stop = () => { src.current?.dispose(); src.current = null; events.current = null; };
  useEffect(() => () => { stop(); buf.current?.stop(); host.current?.dispose(); }, []);
  useEffect(() => { src.current?.setContext?.({ roi: wicketRoi(ground, mapper), strikerPt: strikerImagePoint(ground, mapper), mapper }); events.current?.set({ match, ground, mapper, aspect: aspect(), fps: cam.current.frameRate }); }, [mapper, ground, mode, match]);

  const over = match?.over ?? initialOver(), lastSpeed = [...(match?.deliveries ?? [])].reverse().find(d => d.speed?.kmh)?.speed;
  const broadcast = m => sess.link?.send(m);
  const saveM = async m => { await saveMatch(m); setMatch({ ...m }); };

  /* Counting a ball always uses the umpire's confirmed outcome. */
  const confirm = async outcome => {
    const p = R.current.prop, m = R.current.match; setProp(null); broadcast({ t: 'proposal-clear' }); setFlight(false);
    if (outcome === 'dead') { if (events.current) events.current.pendingDelivery = false; return; }
    const extra = { outcome, speed: p?.speed ?? null, autoDetected: !!p && p.type !== 'manual' };
    if (events.current) await events.current.newDelivery(R.current.sel, extra); else { const d = await startDelivery(m, R.current.sel); Object.assign(d, extra); }
    m.over = applyOutcome(m.over ?? initialOver(), outcome); await saveM(m); setMsg(`Ball counted: ${outcome}${m.over.overJustCompleted ? '. Over complete.' : ''}`);
  };
  const undo = async () => { const m = R.current.match; if (!m.deliveries.length) return; m.deliveries.pop(); m.over = undoLast(m.over ?? initialOver()); await saveM(m); setMsg('Last ball removed'); };
  const onProposal = p => { if (p.type === 'start') { setFlight(true); return; } setFlight(false); setProp(p); broadcast({ t: 'proposal', proposal: p }); };
  const onIncident = inc => { setAlerts(a => [inc, ...a.filter(x => x.id !== inc.id)].slice(0, 5)); broadcast({ t: 'alert', incident: { id: inc.id, type: inc.type, suggestion: inc.suggestion, confidence: inc.confidence, status: inc.status, decision: inc.decision?.value } }); };

  const onCam = info => { cam.current = info; buf.current?.stop(); const b = new VideoBuffer(videoEl.current.srcObject); buf.current = b; setRec(b.start() ? 'recording' : 'not recording'); };
  const startModel = async () => {
    stop(); setMsg('Loading model…');
    try {
      const models = await dbAll('models'), m = models.find(x => x.id === 'ball');
      if (!m) { setMsg('No model installed yet. Add one on the Models page, or try Demo.'); setMode('off'); return; }
      const p = new VisionPipeline(); await p.loadDetector(await m.blob.arrayBuffer());
      const pm = models.find(x => x.id === 'pose'); let note = 'no pose model';
      if (pm) { try { note = `pose on ${await p.loadPose(await pm.blob.arrayBuffer())}`; } catch (e) { note = `pose failed: ${e.message}`; } }
      src.current = p; const ev = new EventManager(p, () => buf.current, onIncident); ev.onProposal = onProposal; events.current = ev; setMode('model'); setMsg(`${m.name}, ${note}`);
    } catch (e) { setMsg(`Model failed to load: ${e.message}`); setMode('off'); }
  };
  const startDemo = () => { stop(); src.current = new DemoSource(); setMode('demo'); setMsg('Demo: the ball is simulated'); };
  const off = () => { stop(); setMode('off'); setMsg(''); };
  const upright = () => {
    const p = src.current; if (!p?.batsmanSnap?.present) return setMsg('Batsman not tracked. Stand upright in view and try again.');
    const r = captureUpright(makeEntry(performance.now() / 1000, p).body, ground, mapper, aspect());
    if (!r.ok) return setMsg(r.reason); saveM({ ...match, uprightRef: { waistUnits: r.waistUnits, capturedAt: Date.now() } }); setMsg(`Waist reference saved: ${r.waistUnits.toFixed(2)} ${ground.unit}`);
  };
  const setWicket = () => { const ok = src.current?.wicket?.captureBaseline(); setMsg(ok ? 'Wicket baseline set' : 'Baseline needs all 3 stumps and 2 bails in view'); };

  /* Link to the admin device. */
  const cmds = useRef({}); cmds.current = { outcome: m => confirm(m.outcome), manualBall: () => setProp({ type: 'manual', speed: null }), flag: () => events.current?.flag(), startAI: startModel, stopAI: off, setWicket, upright, undoBall: undo };
  useEffect(() => {
    if (sess.role !== 'camera' || !sess.link || !sess.connected) return; host.current?.dispose();
    host.current = new CameraHost(sess.link, {
      getVideo: () => videoEl.current, getGround: () => R.current.ground, getMatch: () => ({ name: R.current.match?.name }),
      getStatus: () => { const c = R.current, st = c.stats, b = batt.current; return { res: cam.current.width ? `${cam.current.width}×${cam.current.height}` : '–', videoFps: vfps.current, ai: c.mode, infFps: st.fps, ms: st.ms, wicket: st.wicket?.state, calibrated: c.mapper.ready, rec: c.rec, over: c.match?.over ?? initialOver(), lastSpeed: [...(c.match?.deliveries ?? [])].reverse().find(d => d.speed?.kmh)?.speed ?? null, battery: b?.level ?? null, charging: b?.charging, msg: c.msg }; },
      onCalib: async pts => { const g = { ...R.current.ground, calibration: { imagePoints: pts, savedAt: Date.now() } }; if (!new CoordinateMapper(g).ready) return null; await dbPut('grounds', g); onGround(g); return g; },
      onCommand: m => cmds.current[m.name]?.(m) });
    return () => { host.current?.dispose(); host.current = null; };
  }, [sess.connected]);

  useEffect(() => {
    if (mode === 'off') return; let raf, last = 0;
    const loop = t => { const s = src.current; if (videoEl.current && s) s.process(videoEl.current);
      if (s && t - last > 500) { last = t; const d = mode === 'model' ? gov.current.observe(s.stats.ms, s.stats.poseMs) : { level: 0 }; if (mode === 'model') { s.inferEvery = d.inferEvery; s.poseEvery = d.poseEvery; }
        setStats({ wicket: s.wicketSnap, bat: s.batSnap?.state, pose: s.batsmanSnap?.present, fps: s.stats.fps, ms: Math.round(s.stats.ms), state: s.track.state, gate: assessTrack(s.track.history), err: s.error, throttle: d.level }); }
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [mode]);

  const draw = (ctx, rect) => {
    drawGroundOverlay(ctx, rect, ground, mapper, show); const sc = src.current;
    if (sc && mode === 'model') { if (show.wicket) drawWicket(ctx, rect, sc.wicketSnap); if (show.body) drawPose(ctx, rect, sc.batsmanSnap); if (show.bat) drawBat(ctx, rect, sc.batSnap); }
    if (show.ball && sc) drawBall(ctx, rect, sc.track);
  };
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  const top = alerts[0], batters = match?.batters ?? [], bowlers = match?.bowlers ?? [];
  return (
    <div className="full live">
      <CameraView draw={draw} onVideo={v => (videoEl.current = v)} onInfo={onCam} onFps={n => (vfps.current = n)}>
        {!mapper.ready && <div className="camerr"><p>This ground is not calibrated yet.</p><div className="row"><button onClick={() => go('calibrate')}>Calibrate here</button>{sess.connected && <span className="muted">or calibrate from the admin device</span>}</div></div>}
        <div className="chips">
          <span className={`chip ${rec === 'recording' ? 'ok' : 'bad'}`}>{rec === 'recording' ? 'Recording' : 'Not recording'}</span>
          <span className={`chip ${mode === 'model' ? 'ok' : mode === 'demo' ? 'warn' : ''}`}>{mode === 'model' ? 'AI on' : mode === 'demo' ? 'Demo: simulated ball' : 'AI off'}</span>
          {sess.connected && <span className="chip ok">Admin linked</span>}{flight && <span className="chip warn">Ball in flight</span>}{stats.throttle > 0 && <span className="chip warn">Slowed to keep up</span>}
          {mode === 'model' && <span className={`chip w-${stats.wicket?.state}`}>Wicket: {stats.wicket?.hasBaseline ? stats.wicket.state : 'no baseline'}</span>}
        </div>
        <Scorebug st={{ over, lastSpeed }} />
        {top && <div className="alert"><b>Incident detected</b> {top.type.replaceAll('-', ' ')}: {top.suggestion.replaceAll('-', ' ')} ({Math.round(top.confidence * 100)}%) <button onClick={() => go('review', top.id)}>{top.status === 'recording' ? 'Review (still recording)' : 'Review'}</button></div>}
        {msg && <div className="toast">{msg}{stats.err ? `, ${stats.err}` : ''}</div>}
        {prop && <div className="proposal float"><h3>{prop.type === 'manual' ? 'Count this ball as' : 'Delivery detected'}</h3>
          {prop.speed?.kmh && <p className="speed">{Math.round(prop.speed.kmh.mid)} <small>km/h, range {Math.round(prop.speed.kmh.min)} to {Math.round(prop.speed.kmh.max)}</small></p>}
          {prop.speed && !prop.speed.kmh && <p className="muted">Speed not measured: {prop.speed.reason}</p>}
          <div className="grid2">{OUT.map(([k, l]) => <button key={k} className={k === 'legal' ? '' : 'ghost'} onClick={() => confirm(k)}>{l}</button>)}</div></div>}
        <div className="bar">
          <button className="ghost" onClick={() => go('home')}>Exit</button>
          {batters.length > 0 && <select value={sel.batter} onChange={e => setSel({ ...sel, batter: e.target.value })}><option value="">Batter</option>{batters.map(b => <option key={b}>{b}</option>)}</select>}
          {bowlers.length > 0 && <select value={sel.bowler} onChange={e => setSel({ ...sel, bowler: e.target.value })}><option value="">Bowler</option>{bowlers.map(b => <option key={b}>{b}</option>)}</select>}
          <button onClick={() => setProp({ type: 'manual', speed: null })}>Count a ball</button>
          <button className="ghost" onClick={() => events.current ? events.current.flag() : setMsg('Start the AI first to flag incidents')}>Flag incident</button>
          <button className={mode === 'model' ? 'on' : 'ghost'} onClick={mode === 'model' ? off : startModel}>{mode === 'model' ? 'Stop AI' : 'Start AI'}</button>
          <button className="ghost" onClick={() => setMenu(!menu)} aria-expanded={menu}>More</button>
        </div>
        {menu && <div className="menu"><div className="row">{TOGGLES.map(([k, l]) => <button key={k} className={show[k] ? 'on' : 'ghost'} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}</div>
          <div className="row">{mode === 'model' && <><button className="ghost" onClick={setWicket}>Set wicket</button><button className="ghost" onClick={upright}>Capture upright</button></>}
            <button className={mode === 'demo' ? 'on' : 'ghost'} onClick={mode === 'demo' ? off : startDemo}>Demo</button><button className="ghost" onClick={undo}>Undo last ball</button>
            <button className="ghost" onClick={() => go('calibrate')}>Recalibrate</button><button className="ghost" onClick={() => go('pair')}>Admin link</button><button className="ghost" onClick={fs}>Full screen</button></div></div>}
      </CameraView>
    </div>
  );
}
