import { useEffect, useState } from 'react';
import { incidentsFor } from '../match/MatchManager.js';
import { saveMatch } from '../match/MatchManager.js';
import { compareSpeeds } from '../rules/SpeedEngine.js';
import { exportJSON, exportCSV, exportHTML } from '../match/exportReport.js';
export default function History({ match, go }) {
  const [list, setList] = useState([]); const [, force] = useState(0); useEffect(() => { match && incidentsFor(match.id).then(setList); }, [match]);
  if (!match) return <section className="page"><p>No match yet. Set one up first.</p></section>;
  const setRef = async (d, v) => { d.refKmh = v > 0 ? v : null; await saveMatch(match); force(n => n + 1); };
  const cmp = compareSpeeds(match.deliveries.filter(d => d.speed?.kmh && d.refKmh).map(d => ({ app: d.speed.kmh.mid, ref: d.refKmh })));
  return (
    <section className="page"><h2>{match.name}: delivery history</h2>
      <h3>Deliveries</h3>
      <table><thead><tr><th>#</th><th>Batter</th><th>Bowler</th><th>Result</th><th>Speed (km/h)</th><th>Radar or gate reading</th></tr></thead><tbody>
        {match.deliveries.map(d => <tr key={d.no}><td>{d.no}</td><td>{d.batter}</td><td>{d.bowler}</td><td>{d.outcome ?? 'n/a'}</td><td>{d.speed?.kmh ? `${Math.round(d.speed.kmh.mid)} (${Math.round(d.speed.kmh.min)}–${Math.round(d.speed.kmh.max)})` : d.speed?.reason ?? '–'}</td><td><input className="mini" type="number" defaultValue={d.refKmh ?? ''} onBlur={e => setRef(d, parseFloat(e.target.value))} /></td></tr>)}
        {!match.deliveries.length && <tr><td colSpan="6" className="muted">No deliveries counted yet.</td></tr>}</tbody></table>
      {cmp ? <p>Speed check against your readings: average error <b>{cmp.meanAbsPct.toFixed(1)}%</b> over {cmp.n} deliveries (bias {cmp.biasPct > 0 ? '+' : ''}{cmp.biasPct.toFixed(1)}%, worst {cmp.worstAbsPct.toFixed(1)}%).</p> : <p className="muted">Type a radar or timing-gate speed beside a delivery to measure how accurate the app's speed is on your ground.</p>}
      <h3>Incidents</h3>
      <p className="muted">{match.deliveries.length} deliveries · {list.length} incidents</p>
      <div className="row"><button className="ghost" onClick={() => exportJSON(match, list)}>Export JSON</button><button className="ghost" onClick={() => exportCSV(match, list)}>Export CSV</button><button className="ghost" onClick={() => exportHTML(match, list)}>Export report (HTML)</button></div>
      <table><thead><tr><th>#</th><th>Batter</th><th>Bowler</th><th>Incident</th><th>AI</th><th>Decision</th><th /></tr></thead><tbody>
        {list.map(i => { const d = match.deliveries[i.delivery - 1]; return <tr key={i.id}><td>{i.delivery || '–'}</td><td>{d?.batter}</td><td>{d?.bowler}</td><td>{i.type}</td><td>{i.suggestion} ({Math.round((i.confidence ?? 0) * 100)}%)</td><td>{i.decision?.value ?? 'pending'}</td><td><button onClick={() => go('review', i.id)}>Review</button></td></tr>; })}
        {!list.length && <tr><td colSpan="7" className="muted">No incidents recorded.</td></tr>}</tbody></table>
    </section>);
}
