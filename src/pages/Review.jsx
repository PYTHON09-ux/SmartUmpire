import { useEffect, useRef, useState } from 'react';
import ClipPlayer from '../components/ClipPlayer.jsx';
import { drawReconstruction } from '../replay/AnimationRenderer.js';
import { dbGet, dbPut } from '../storage/db.js';
import { session } from '../link/session.js';

const OPTS = { 'run-out': ['out', 'not-out', 'inconclusive'], stumping: ['out', 'not-out', 'inconclusive'], 'above-waist-no-ball': ['no-ball', 'legal', 'inconclusive'], wide: ['wide', 'legal', 'inconclusive'] };
const ALL = ['out', 'not-out', 'no-ball', 'legal', 'wide', 'inconclusive'], LABEL = { out: 'Out', 'not-out': 'Not out', 'no-ball': 'No-ball', legal: 'Legal delivery', wide: 'Wide', inconclusive: 'Inconclusive' };
const AGREE = { 'possible-run-out': 'out', 'possible-stumping': 'out', 'likely-not-out': 'not-out', 'possible-no-ball': 'no-ball', legal: 'legal', 'possible-wide': 'wide' };

export default function Review({ id, go }) {
  const [inc, setInc] = useState(null), [clip, setClip] = useState(null), [T, setT] = useState(0), [note, setNote] = useState(''), cv = useRef();
  useEffect(() => { (async () => { const i = await dbGet('incidents', id); setInc(i); setT(i?.t ?? 0); setNote(i?.decision?.note ?? ''); if (i?.clipId) setClip(await dbGet('clips', i.clipId)); })(); }, [id]);
  useEffect(() => { if (!inc || !cv.current) return; const c = cv.current, d = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); drawReconstruction(x, w, h, inc, T); }, [inc, T]);
  if (!inc) return <div className="page">Loading…</div>;
  const a = inc.analysis, opts = OPTS[inc.type] ?? ALL;
  const decide = async v => { const d = { value: v, note, at: Date.now(), aiSuggestion: inc.suggestion, overridden: AGREE[inc.suggestion] ? AGREE[inc.suggestion] !== v : null }; const n = { ...inc, decision: d }; await dbPut('incidents', n); setInc(n); if (session.role === 'admin' && session.connected) session.link.send({ t: 'decision', id: inc.id, decision: d }); };
  return (
    <div className="review">
      <header><button className="ghost" onClick={() => go('history')}>Back</button><div><h2>INCIDENT DETECTED</h2><span className="muted">{inc.type.replaceAll('-', ' ')} · delivery {inc.delivery || '–'} · {new Date(inc.createdAt).toLocaleTimeString()}</span></div>
        <div className="conf"><b>{Math.round((inc.confidence ?? 0) * 100)}%</b><small>AI confidence</small></div></header>
      <div className="cols">
        <div>{clip ? <ClipPlayer clip={clip} eventT={inc.t} onTime={setT} T={T} /> : <div className="novid"><p>{inc.status === 'recording' ? 'Still recording the post-incident footage…' : inc.note ?? 'No video saved for this incident.'}</p><input type="range" min={inc.tStart} max={inc.tEnd} step=".03" value={T} onChange={e => setT(parseFloat(e.target.value))} /></div>}</div>
        <canvas ref={cv} className="recon" />
      </div>
      <div className="cols">
        <div className="panel"><h3>AI observations</h3>
          <p><b>Suggestion:</b> {inc.suggestion.replaceAll('-', ' ')} <span className="muted">(advisory only)</span></p>
          {a.observed?.length > 0 && <><h4>Observed (detections)</h4><ul>{a.observed.map(o => <li key={o}>{o}</li>)}</ul></>}
          {a.inferred?.length > 0 && <><h4>Inferred</h4><ul>{a.inferred.map(o => <li key={o}>{o}</li>)}</ul></>}
          {a.assumptions && <><h4>Assumptions</h4><ul>{a.assumptions.map(o => <li key={o}>{o}</li>)}</ul></>}
          {a.caveat && <p className="muted">{a.caveat}</p>}</div>
        <div className="panel"><h3>Umpire's decision</h3>
          <div className="row">{opts.map(v => <button key={v} className={inc.decision?.value === v ? 'on' : 'ghost'} onClick={() => decide(v)}>{LABEL[v]}</button>)}</div>
          <textarea placeholder="Optional note" value={note} onChange={e => setNote(e.target.value)} rows={2} />
          {inc.decision && <p className="muted">Saved: {LABEL[inc.decision.value]}{inc.decision.overridden ? ' (overrides AI suggestion)' : ''}. You can change it at any time.</p>}</div>
      </div>
    </div>
  );
}
