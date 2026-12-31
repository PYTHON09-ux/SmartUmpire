import { useEffect, useState } from 'react';
import { dbAll } from '../storage/db.js';
import { useSession } from '../link/session.js';
const Mark = ({ ok }) => <span className={`mark ${ok ? 'ok' : ''}`} aria-label={ok ? 'ready' : 'not ready'}>{ok ? '✓' : ''}</span>;
export default function Home({ ground, match, go }) {
  const [models, setModels] = useState({}), s = useSession();
  useEffect(() => { dbAll('models').then(a => setModels(Object.fromEntries(a.map(m => [m.id, m])))); }, []);
  const steps = [
    { ok: !!ground && ground.pitchLength > 0, title: 'Ground measured', hint: ground ? `${ground.name}: ${ground.pitchLength} ${ground.unit} pitch` : 'Enter your pitch and crease measurements', go: 'ground', cta: 'Edit ground' },
    { ok: !!match, title: 'Match created', hint: match ? `${match.teamA} v ${match.teamB}` : 'Teams, batsmen and bowlers', go: 'match', cta: 'Set up match' },
    { ok: !!models.ball, title: 'Ball and wicket model installed', hint: models.ball ? models.ball.name : 'Train one with the Colab notebook, then upload it', go: 'settings', cta: 'Models' },
    { ok: !!models.pose, title: 'Batsman pose model installed', hint: models.pose ? 'Ready for offline use' : 'One download while online', go: 'settings', cta: 'Models' },
    { ok: !!ground?.calibration, title: 'Camera calibrated', hint: ground?.calibration ? 'Calibrate again if the phone is moved' : 'Mark the four pitch corners', go: 'calibrate', cta: 'Calibrate here' },
    { ok: s.connected, title: 'Admin device connected', hint: s.connected ? 'Linked' : 'Optional: control and review from another device', go: 'pair', cta: 'Connect' }];
  const next = steps.find(x => !x.ok && x.go !== 'pair');
  return (
    <div className="home">
      <header className="hero"><h1>Umpire AI</h1><p>A second pair of eyes for turf cricket. It watches the camera, measures what it can, and tells you when it is not sure. You make every call.</p>
        <div className="row"><button className="big" onClick={() => go(next ? next.go : 'live')}>{next ? next.cta : 'Open umpire view'}</button>{!next && <button className="big ghost" onClick={() => go('pair')}>Connect admin device</button>}</div></header>
      <section className="ready"><h2>Ready for the match?</h2>
        <ol>{steps.map(x => <li key={x.title}><Mark ok={x.ok} /><div><b>{x.title}</b><small>{x.hint}</small></div><button className="ghost" onClick={() => go(x.go)}>{x.cta}</button></li>)}</ol></section>
      <section className="shortcuts"><button className="ghost" onClick={() => go('live')} disabled={!ground?.calibration}>Umpire view</button><button className="ghost" onClick={() => go('history')}>Deliveries and speed</button><button className="ghost" onClick={() => go('analytics')}>Analytics</button></section>
    </div>);
}
