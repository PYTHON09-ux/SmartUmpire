import { useEffect, useState } from 'react';
import { incidentsFor } from '../match/MatchManager.js';
import { computeAnalytics } from '../match/analytics.js';
export default function Analytics({ match }) {
  const [a, setA] = useState(null); useEffect(() => { match && incidentsFor(match.id).then(l => setA(computeAnalytics(l))); }, [match]);
  if (!a) return <section className="page"><p>No match data.</p></section>; const pct = v => v == null ? 'n/a' : `${Math.round(v * 100)}%`;
  return (<section className="page"><h2>Match analytics</h2>
    <div className="grid"><div className="panel"><h3>{a.total}</h3>incidents ({a.decided} decided, {a.pending} pending)</div><div className="panel"><h3>{pct(a.inconclusiveRate)}</h3>inconclusive</div>
      <div className="panel"><h3>{pct(a.agreementRate)}</h3>umpire agreed with AI ({a.comparable} comparable)</div><div className="panel"><h3>{a.overrides}</h3>overrides</div><div className="panel"><h3>{pct(a.avgConfidence)}</h3>average confidence</div></div>
    <h3>By type</h3><ul>{Object.entries(a.byType).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul><h3>Decisions</h3><ul>{Object.entries(a.byDecision).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul>
    <p className="muted">Agreement is a record of this match only. It measures how often you agreed with the AI, not whether the AI was right.</p></section>);
}
