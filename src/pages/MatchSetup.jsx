import { newMatch, saveMatch } from '../match/MatchManager.js';
const lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
export default function MatchSetup({ match, setMatch, grounds, go }) {
  const m = match ?? newMatch(grounds[0]?.id); const set = (k, v) => setMatch({ ...m, [k]: v }), setS = (k, v) => setMatch({ ...m, settings: { ...m.settings, [k]: v } });
  return (
    <section className="page"><h2>Match setup</h2>
      <div className="grid">
        <label>Tournament<input value={m.tournament} onChange={e => set('tournament', e.target.value)} /></label>
        <label>Match name<input value={m.name} onChange={e => set('name', e.target.value)} /></label>
        <label>Team A<input value={m.teamA} onChange={e => set('teamA', e.target.value)} /></label>
        <label>Team B<input value={m.teamB} onChange={e => set('teamB', e.target.value)} /></label>
        <label>Ground<select value={m.groundId ?? ''} onChange={e => set('groundId', e.target.value)}>{grounds.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>Seconds kept before incident<input type="number" min="1" max="5" value={m.settings.preSec} onChange={e => setS('preSec', +e.target.value)} /></label>
        <label>Seconds kept after incident<input type="number" min="1" max="5" value={m.settings.postSec} onChange={e => setS('postSec', +e.target.value)} /></label>
        <label className="chk"><input type="checkbox" checked={m.settings.saveAll} onChange={e => setS('saveAll', e.target.checked)} /> Save a clip of every delivery (uses more storage)</label>
        <label>Batsmen (one per line)<textarea rows={5} value={m.batters.join('\n')} onChange={e => set('batters', lines(e.target.value))} /></label>
        <label>Bowlers (one per line)<textarea rows={5} value={m.bowlers.join('\n')} onChange={e => set('bowlers', lines(e.target.value))} /></label>
      </div>
      <div className="row"><button onClick={async () => { await saveMatch(m); setMatch(m); go('home'); }}>Save match</button></div>
    </section>);
}
