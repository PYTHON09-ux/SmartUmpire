import { useEffect, useState } from 'react';
import Ground from './pages/Ground.jsx';
import Calibrate from './pages/Calibrate.jsx';
import Live from './pages/Live.jsx';
import Settings from './pages/Settings.jsx';
import { dbAll, dbPut } from './storage/db.js';
import { newGroundConfig } from './ground/GroundConfig.js';

export default function App() {
  const [page, setPage] = useState('home');
  const [grounds, setGrounds] = useState([]); const [activeId, setActiveId] = useState(null); const [ready, setReady] = useState(false);
  useEffect(() => { (async () => {
    let all = await dbAll('grounds');
    if (!all.length) { const g = newGroundConfig(); await dbPut('grounds', g); all = [g]; }
    setGrounds(all); setActiveId(all[0].id); setReady(true);
  })(); }, []);
  const ground = grounds.find(g => g.id === activeId);
  const update = g => setGrounds(grounds.map(x => x.id === g.id ? g : x));
  if (!ready) return <div className="page">Loading…</div>;
  if (page === 'calibrate') return <Calibrate ground={ground} update={update} go={setPage} />;
  if (page === 'live') return <Live ground={ground} go={setPage} />;
  if (page === 'settings') return <><Nav go={setPage} /><Settings /></>;
  if (page === 'ground') return <><Nav go={setPage} /><Ground {...{ grounds, setGrounds, activeId, setActiveId }} go={setPage} /></>;
  return (
    <><Nav go={setPage} />
      <section className="page home">
        <h1>Umpire AI</h1>
        <p>Decision support for tennis-ball cricket. Everything runs on this device; no video leaves it.</p>
        <div className="steps">
          <button onClick={() => setPage('ground')}>1. Set up your ground</button>
          <button onClick={() => setPage('calibrate')} disabled={!ground}>2. Calibrate the camera</button>
          <button onClick={() => setPage('live')} disabled={!ground?.calibration}>3. Open umpire view</button>
        </div>
        <p className="muted">Active ground: {ground?.name} {ground?.calibration ? '(calibrated)' : '(not calibrated)'}. Ball detection needs a trained model (Models page); demo mode shows the tracker without one.</p>
      </section></>
  );
}
const Nav = ({ go }) => <nav><b onClick={() => go('home')}>Umpire AI</b><button className="ghost" onClick={() => go('ground')}>Grounds</button><button className="ghost" onClick={() => go('settings')}>Models</button></nav>;
