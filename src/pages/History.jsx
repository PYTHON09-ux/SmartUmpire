import { useEffect, useState } from 'react';
import { incidentsFor } from '../match/MatchManager.js';
import { exportJSON, exportCSV, exportHTML } from '../match/exportReport.js';
export default function History({ match, go }) {
  const [list, setList] = useState([]); useEffect(() => { match && incidentsFor(match.id).then(setList); }, [match]);
  if (!match) return <section className="page"><p>No match yet. Set one up first.</p></section>;
  return (
    <section className="page"><h2>{match.name}: delivery history</h2>
      <p className="muted">{match.deliveries.length} deliveries · {list.length} incidents</p>
      <div className="row"><button className="ghost" onClick={() => exportJSON(match, list)}>Export JSON</button><button className="ghost" onClick={() => exportCSV(match, list)}>Export CSV</button><button className="ghost" onClick={() => exportHTML(match, list)}>Export report (HTML)</button></div>
      <table><thead><tr><th>#</th><th>Batter</th><th>Bowler</th><th>Incident</th><th>AI</th><th>Decision</th><th /></tr></thead><tbody>
        {list.map(i => { const d = match.deliveries[i.delivery - 1]; return <tr key={i.id}><td>{i.delivery || '–'}</td><td>{d?.batter}</td><td>{d?.bowler}</td><td>{i.type}</td><td>{i.suggestion} ({Math.round((i.confidence ?? 0) * 100)}%)</td><td>{i.decision?.value ?? 'pending'}</td><td><button onClick={() => go('review', i.id)}>Review</button></td></tr>; })}
        {!list.length && <tr><td colSpan="7" className="muted">No incidents recorded.</td></tr>}</tbody></table>
    </section>);
}
