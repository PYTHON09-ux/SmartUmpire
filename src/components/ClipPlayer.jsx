import { useEffect, useRef, useState } from 'react';
import { ReplayEngine } from '../replay/ReplayEngine.js';

/** Original footage only: no AI overlays are ever drawn on this video. */
export default function ClipPlayer({ clip, eventT, onTime, T }) {
  const vref = useRef(), eng = useRef(), [rate, setRate] = useState(1), [playing, setPlaying] = useState(false), [zoom, setZoom] = useState(1), [sync, setSync] = useState(0), [ready, setReady] = useState(false);
  useEffect(() => {
    const e = new ReplayEngine(vref.current, clip, onTime); eng.current = e;
    e.seek(Math.min(clip.tEnd, Math.max(clip.tStart, eventT))).then(() => setReady(true)); return () => e.dispose();
  }, [clip]);
  const e = () => eng.current, fps = clip.fps || 30;
  const pos = t => `${((t - clip.tStart) / (clip.tEnd - clip.tStart)) * 100}%`;
  return (
    <div className="player">
      <div className="vwrap"><video ref={vref} playsInline muted style={{ transform: `scale(${zoom})` }} /><span className="tag">ORIGINAL FOOTAGE</span></div>
      <div className="slider"><input type="range" min={clip.tStart} max={clip.tEnd} step={1 / fps} value={Math.min(clip.tEnd, Math.max(clip.tStart, T ?? clip.tStart))} onChange={ev => e().seek(parseFloat(ev.target.value))} /><i className="mark" style={{ left: pos(eventT) }} title="Incident" /></div>
      <div className="row ctl">
        <button className="ghost" onClick={() => e().seek(eventT - 3)}>−3 s</button>
        <button className="ghost" onClick={() => e().step(-1)} aria-label="Previous frame">◀ frame</button>
        <button onClick={async () => { if (playing) { e().pause(); setPlaying(false); } else { await e().play(); setPlaying(true); } }}>{playing ? 'Pause' : 'Play'}</button>
        <button className="ghost" onClick={() => e().step(1)} aria-label="Next frame">frame ▶</button>
        <button className="ghost" onClick={() => e().seek(eventT)}>Incident</button>
        <button className="ghost" onClick={() => e().seek(eventT + 3)}>+3 s</button>
      </div>
      <div className="row ctl">{[0.1, 0.25, 0.5, 1].map(r => <button key={r} className={rate === r ? 'on' : 'ghost'} onClick={() => { setRate(r); e().setRate(r); }}>{r}×</button>)}
        <button className="ghost" onClick={() => setZoom(z => (z >= 3 ? 1 : z + 1))}>Zoom {zoom}×</button>
        <button className="ghost" onClick={() => { const s = sync - 1 / fps; setSync(s); e().setSync(s); }}>Sync −</button><span className="muted">{(sync * 1000).toFixed(0)} ms</span>
        <button className="ghost" onClick={() => { const s = sync + 1 / fps; setSync(s); e().setSync(s); }}>Sync +</button></div>
    </div>
  );
}
