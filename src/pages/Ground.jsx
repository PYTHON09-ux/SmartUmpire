import { newGroundConfig, validateGround, UNITS } from '../ground/GroundConfig.js';
import { dbPut, dbDelete } from '../storage/db.js';

const FIELDS = [
  ['pitchLength', 'Pitch length', "Striker's stumps to bowler's stumps"], ['pitchWidth', 'Pitch width', 'Strip you will mark with 4 corners'],
  ['strikerCrease', "Striker's (popping) crease", "Distance from striker's stumps"], ['bowlerCrease', "Bowler's crease", "Distance from bowler's stumps"],
  ['returnCreaseHalfWidth', 'Return crease offset', 'Each side of centre line'], ['returnCreaseLength', 'Return crease length', 'Extends from popping crease'],
  ['wideLeft', 'Left wide line', 'From centre line, as seen from camera'], ['wideRight', 'Right wide line', 'From centre line, as seen from camera'],
  ['stumpSpacing', 'Stump half-span', 'Centre line to outer stump'], ['stumpHeight', 'Stump height', 'Used by height logic later']
];

export default function Ground({ grounds, setGrounds, activeId, setActiveId, go }) {
  const g = grounds.find(x => x.id === activeId);
  const save = async next => { setGrounds(grounds.map(x => x.id === next.id ? next : x)); await dbPut('grounds', next); };
  const add = async () => { const n = newGroundConfig(); setGrounds([...grounds, n]); setActiveId(n.id); await dbPut('grounds', n); };
  const del = async () => { await dbDelete('grounds', g.id); const rest = grounds.filter(x => x.id !== g.id); setGrounds(rest); setActiveId(rest[0]?.id ?? null); };
  const errors = g ? validateGround(g) : [];
  return (
    <section className="page">
      <h2>Ground configuration</h2>
      <p className="muted">Every number is yours. The app contains no official cricket dimensions, so enter your tournament's measurements.</p>
      <div className="row">
        <select value={activeId ?? ''} onChange={e => setActiveId(e.target.value)}>{grounds.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button onClick={add}>New ground</button>{g && <button className="ghost" onClick={del}>Delete</button>}
      </div>
      {g && <>
        <div className="grid">
          <label>Ground name<input value={g.name} onChange={e => save({ ...g, name: e.target.value })} /></label>
          <label>Unit<select value={g.unit} onChange={e => save({ ...g, unit: e.target.value })}>{UNITS.map(u => <option key={u}>{u}</option>)}</select></label>
          {FIELDS.map(([k, l, h]) => <label key={k}>{l} ({g.unit})<input type="number" step="0.1" value={g[k]} onChange={e => save({ ...g, [k]: parseFloat(e.target.value) || 0 })} /><small>{h}</small></label>)}
        </div>
        {errors.map(e => <p className="warn" key={e}>{e}</p>)}
        <div className="row"><button disabled={errors.length > 0} onClick={() => go('calibrate')}>Calibrate camera for this ground</button></div>
      </>}
    </section>
  );
}
