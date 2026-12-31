import { useEffect, useState } from 'react';
import { useSession } from '../link/session.js';
import { dbAll } from '../storage/db.js';

const OUT = [['legal', 'Legal ball'], ['wide', 'Wide'], ['no-ball', 'No-ball'], ['dead', 'Not a delivery']];
export function Scorebug({ st }) {
  const o = st?.over; if (!o) return null;
  return (<div className="scorebug"><div className="sb-over"><small>Over</small><b>{o.over}</b></div>
    <div className="pips">{Array.from({ length: o.ballsPerOver }, (_, i) => <i key={i} className={i < o.legal ? 'on' : ''} />)}{o.wides + o.noBalls > 0 && <span className="extras">+{o.wides + o.noBalls}</span>}</div>
    <div className="sb-speed"><b>{st.lastSpeed?.kmh ? Math.round(st.lastSpeed.kmh.mid) : '–'}</b><small>km/h</small></div></div>);
}
export default function Admin({ go }) {
  const s = useSession(), [tab, setTab] = useState('live'), st = s.status, send = m => s.link?.send(m);
  const open = async id => { const local = (await dbAll('incidents')).find(i => i.id === id); if (local?.clipId || s.ready[id] === 'ready') return go('review', id); send({ t: 'getIncident', id }); const iv = setInterval(() => { if (s.ready[id]) { clearInterval(iv); go('review', id); } }, 300); setTimeout(() => clearInterval(iv), 60000); };
  if (!s.connected) return <section className="page narrow"><h2>Not connected</h2><p className="muted">The link to the camera phone is closed. The camera keeps recording on its own.</p><div className="row"><button onClick={() => go('pair')}>Reconnect</button><button className="ghost" onClick={() => go('home')}>Home</button></div></section>;
  return (
    <div className="admin">
      <header className="adminbar"><b>Admin</b><nav className="tabs">{[['live', 'Live'], ['calibrate', 'Calibrate'], ['incidents', `Incidents${s.alerts.length ? ` (${s.alerts.length})` : ''}`]].map(([k, l]) => <button key={k} className={tab === k ? 'on' : 'ghost'} onClick={() => setTab(k)}>{l}</button>)}</nav><span className="chip ok">Connected</span><button className="ghost" onClick={() => go('home')}>Leave</button></header>
      {tab === 'live' && <div className="adminlive">
        <div className="stage">{s.urls.preview ? <img src={s.urls.preview} alt="Live camera preview" /> : <p className="muted">Waiting for the camera preview…</p>}<Scorebug st={st} /></div>
        <aside className="side">
          {s.proposal && <div className="proposal"><h3>Delivery detected</h3>{s.proposal.speed?.kmh ? <p className="speed">{Math.round(s.proposal.speed.kmh.mid)} <small>km/h, range {Math.round(s.proposal.speed.kmh.min)} to {Math.round(s.proposal.speed.kmh.max)}</small></p> : <p className="muted">Speed not measured: {s.proposal.speed?.reason ?? 'unknown'}</p>}
            <div className="grid2">{OUT.map(([k, l]) => <button key={k} className={k === 'legal' ? '' : 'ghost'} onClick={() => send({ t: 'cmd', name: 'outcome', outcome: k })}>{l}</button>)}</div></div>}
          <div className="grid2"><button onClick={() => send({ t: 'cmd', name: 'manualBall' })}>Count a ball</button><button className="ghost" onClick={() => send({ t: 'cmd', name: 'flag' })}>Flag incident</button><button className="ghost" onClick={() => send({ t: 'cmd', name: st?.ai === 'model' ? 'stopAI' : 'startAI' })}>{st?.ai === 'model' ? 'Stop AI' : 'Start AI'}</button><button className="ghost" onClick={() => send({ t: 'cmd', name: 'setWicket' })}>Set wicket</button><button className="ghost" onClick={() => send({ t: 'cmd', name: 'upright' })}>Capture upright</button><button className="ghost" onClick={() => send({ t: 'cmd', name: 'undoBall' })}>Undo last ball</button></div>
          {st && <dl className="facts"><dt>Camera</dt><dd>{st.res}, video {st.videoFps} fps</dd><dt>AI</dt><dd>{st.ai === 'model' ? `${st.infFps} per second, ${st.ms} ms each` : st.ai === 'demo' ? 'Demo' : 'Off'}</dd><dt>Wicket</dt><dd className={`w-${st.wicket}`}>{st.wicket ?? '–'}</dd><dt>Calibration</dt><dd>{st.calibrated ? 'Done' : 'Needed'}</dd><dt>Recording</dt><dd>{st.rec}</dd>{st.battery != null && <><dt>Camera battery</dt><dd>{Math.round(st.battery * 100)}%{st.charging ? ', charging' : ''}</dd></>}</dl>}
          {st?.msg && <p className="muted">{st.msg}</p>}
        </aside></div>}
      {tab === 'calibrate' && <RemoteCalibrate s={s} send={send} />}
      {tab === 'incidents' && <div className="page narrow">{!s.alerts.length && <p className="muted">No incidents yet. They appear here as the camera detects them.</p>}
        {s.alerts.map(a => <div className="incrow" key={a.id}><div><b>{a.type.replaceAll('-', ' ')}</b><small>{a.suggestion.replaceAll('-', ' ')}, {Math.round(a.confidence * 100)}% confidence, {a.status === 'recording' ? 'still recording' : 'ready'}{a.decision ? `, decided: ${a.decision}` : ''}</small></div><button disabled={a.status === 'recording'} onClick={() => open(a.id)}>{s.pending[a.id] ? 'Loading…' : 'Review'}</button></div>)}</div>}
    </div>);
}
const LABELS = ['Near-left', 'Near-right', 'Far-right', 'Far-left'];
function RemoteCalibrate({ s, send }) {
  const [pts, setPts] = useState([]), [zoom, setZoom] = useState(1), [busy, setBusy] = useState(false);
  useEffect(() => { send({ t: 'still' }); }, []);
  useEffect(() => { if (s.calib) setBusy(false); }, [s.calib]);
  const tap = e => { if (pts.length >= 4) return; const r = e.currentTarget.getBoundingClientRect(); setPts([...pts, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }]); };
  const submit = () => { s.calib = null; setBusy(true); send({ t: 'calib', points: pts }); };
  return (
    <div className="calib"><div className="calibimg">
      {s.urls.still ? <div className="zoomwrap" style={{ width: `${zoom * 100}%` }}><img src={s.urls.still} alt="Camera still" onClick={tap} draggable={false} />{pts.map((p, i) => <span className="pt" key={i} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>{i + 1}</span>)}</div> : <p className="muted">Asking the camera for a picture…</p>}</div>
      <aside className="side"><h3>Mark the pitch corners</h3>
        <p>{pts.length < 4 ? `Tap the ${LABELS[pts.length].toLowerCase()} corner of your marked strip.` : 'Send the points to the camera, then check the lines.'}</p>
        <div className="row"><button className="ghost" onClick={() => setZoom(z => (z >= 3 ? 1 : z + 1))}>Zoom {zoom}×</button><button className="ghost" onClick={() => send({ t: 'still' })}>New picture</button></div>
        <div className="row"><button className="ghost" disabled={!pts.length} onClick={() => setPts(pts.slice(0, -1))}>Undo</button><button className="ghost" onClick={() => { setPts([]); s.calib = null; }}>Reset</button></div>
        <button disabled={pts.length < 4 || busy} onClick={submit}>{busy ? 'Applying…' : 'Send to camera'}</button>
        {s.calib && !s.calib.ok && <p className="warn">{s.calib.reason}</p>}
        {s.calib?.ok && s.urls['calib-preview'] && <><p className="ok">Saved on the camera. Check that the lines sit on the real markings:</p><img className="calibprev" src={s.urls['calib-preview']} alt="Calibration check" /></>}</aside></div>);
}
