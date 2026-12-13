import { useMemo, useState } from 'react';
import CameraView from '../components/CameraView.jsx';
import { drawGroundOverlay, drawMarkers } from '../components/overlay.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { dbPut } from '../storage/db.js';

const LABELS = ['Near-left corner', 'Near-right corner', 'Far-right corner', 'Far-left corner'];

export default function Calibrate({ ground, update, go }) {
  const [pts, setPts] = useState(ground.calibration?.imagePoints ?? []);
  const [cameras, setCameras] = useState([]); const [deviceId, setDeviceId] = useState();
  const preview = useMemo(() => pts.length === 4 ? new CoordinateMapper({ ...ground, calibration: { imagePoints: pts } }) : null, [pts, ground]);
  const bad = pts.length === 4 && !preview.ready;
  const save = async () => { const g = { ...ground, calibration: { imagePoints: pts, savedAt: Date.now() } }; update(g); await dbPut('grounds', g); go('live'); };
  const draw = (ctx, rect) => {
    if (preview?.ready) drawGroundOverlay(ctx, rect, { ...ground, calibration: { imagePoints: pts } }, preview, { pitch: true, creases: true, wides: true, stumps: true });
    drawMarkers(ctx, rect, pts, LABELS);
  };
  return (
    <div className="full">
      <CameraView draw={draw} deviceId={deviceId} onTap={p => pts.length < 4 && setPts([...pts, p])}
        onInfo={async () => setCameras(await navigator.mediaDevices.enumerateDevices().then(d => d.filter(x => x.kind === 'videoinput')))}>
        <div className="panel side">
          <h3>Calibrate: {ground.name}</h3>
          <p>{pts.length < 4 ? `Tap the ${LABELS[pts.length].toLowerCase()} of the marked pitch strip.` : bad ? 'Those points cannot form a valid pitch. Reset and tap the corners in order.' : 'Check that the lines sit on your real creases and wide lines. Re-tap if not.'}</p>
          <p className="muted">Corners are the four corners of the strip you configured ({ground.pitchWidth}×{ground.pitchLength} {ground.unit}), at the stump lines.</p>
          {cameras.length > 1 && <select value={deviceId ?? ''} onChange={e => { setDeviceId(e.target.value); }}><option value="">Default camera</option>{cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label || 'Camera'}</option>)}</select>}
          <div className="row"><button className="ghost" onClick={() => setPts(pts.slice(0, -1))} disabled={!pts.length}>Undo</button><button className="ghost" onClick={() => setPts([])}>Reset</button></div>
          <button disabled={!preview?.ready} onClick={save}>Save and start match view</button>
          <button className="ghost" onClick={() => go('home')}>Cancel</button>
        </div>
      </CameraView>
    </div>
  );
}
