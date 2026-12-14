import { useEffect, useState } from 'react';
import Ground from './pages/Ground.jsx';
import Calibrate from './pages/Calibrate.jsx';
import Live from './pages/Live.jsx';
import Settings from './pages/Settings.jsx';
import MatchSetup from './pages/MatchSetup.jsx';
import History from './pages/History.jsx';
import Review from './pages/Review.jsx';
import Analytics from './pages/Analytics.jsx';
import { dbAll, dbPut } from './storage/db.js';
import { newGroundConfig } from './ground/GroundConfig.js';
import { latestMatch } from './match/MatchManager.js';

export default function App() {
  const [page, setPageName] = useState('home'), [arg, setArg] = useState(null), go = (p, a = null) => { setPageName(p); setArg(a); };
  const [grounds, setGrounds] = useState([]), [activeId, setActiveId] = useState(null), [match, setMatch] = useState(null), [ready, setReady] = useState(false);
  useEffect(() => { (async () => {
    let all = await dbAll('grounds'); if (!all.length) { const g = newGroundConfig(); await dbPut('grounds', g); all = [g]; }
    const m = await latestMatch(); setGrounds(all); setActiveId(m?.groundId && all.some(g => g.id === m.groundId) ? m.groundId : all[0].id); setMatch(m); setReady(true);
    navigator.storage?.persist?.(); // ask the browser not to evict match data
  })(); }, []);
  const ground = grounds.find(g => g.id === activeId), update = g => setGrounds(grounds.map(x => x.id === g.id ? g : x));
  const withNav = c => <><Nav go={go} />{c}</>;
  if (!ready) return <div className="page">Loading…</div>;
  if (page === 'calibrate') return <Calibrate ground={ground} update={update} go={go} />;
  if (page === 'live') return <Live ground={ground} match={match} setMatch={setMatch} go={go} />;
  if (page === 'review') return withNav(<Review id={arg} go={go} />);
  if (page === 'settings') return withNav(<Settings />);
  if (page === 'match') return withNav(<MatchSetup match={match} setMatch={m => { setMatch(m); m.groundId && setActiveId(m.groundId); }} grounds={grounds} go={go} />);
  if (page === 'history') return withNav(<History match={match} go={go} />);
  if (page === 'analytics') return withNav(<Analytics match={match} />);
  if (page === 'ground') return withNav(<Ground {...{ grounds, setGrounds, activeId, setActiveId }} go={go} />);
  return withNav(
    <section className="page home"><h1>Umpire AI</h1>
      <p>Decision support for tennis-ball cricket. Everything runs on this device; no video leaves it. The AI only suggests; you decide.</p>
      <div className="steps">
        <button onClick={() => go('ground')}>1. Set up your ground</button>
        <button onClick={() => go('match')}>2. Set up the match</button>
        <button onClick={() => go('calibrate')} disabled={!ground}>3. Calibrate the camera</button>
        <button onClick={() => go('live')} disabled={!ground?.calibration}>4. Open umpire view</button>
        <div className="row"><button className="ghost" onClick={() => go('history')}>Deliveries and reviews</button><button className="ghost" onClick={() => go('analytics')}>Analytics</button></div>
      </div>
      <p className="muted">Ground: {ground?.name} {ground?.calibration ? '(calibrated)' : '(not calibrated)'} · Match: {match ? `${match.name}, ${match.deliveries.length} deliveries` : 'none yet'}.</p></section>);
}
const Nav = ({ go }) => <nav><b onClick={() => go('home')}>Umpire AI</b><button className="ghost" onClick={() => go('ground')}>Grounds</button><button className="ghost" onClick={() => go('history')}>History</button><button className="ghost" onClick={() => go('settings')}>Models</button></nav>;
