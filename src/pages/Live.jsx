import { useMemo, useState } from 'react';
import CameraView from '../components/CameraView.jsx';
import { drawGroundOverlay } from '../components/overlay.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';

const TOGGLES = [['pitch', 'Pitch'], ['creases', 'Creases'], ['wides', 'Wides'], ['stumps', 'Stumps']];

export default function Live({ ground, go }) {
  const mapper = useMemo(() => new CoordinateMapper(ground), [ground]);
  const [show, setShow] = useState({ pitch: true, creases: true, wides: true, stumps: true });
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  return (
    <div className="full">
      <CameraView draw={(ctx, rect) => drawGroundOverlay(ctx, rect, ground, mapper, show)}>
        {!mapper.ready && <div className="camerr"><p>This ground is not calibrated yet.</p><button onClick={() => go('calibrate')}>Calibrate</button></div>}
        <div className="bar">
          <button className="ghost" onClick={() => go('home')}>Exit</button>
          {TOGGLES.map(([k, l]) => <button key={k} className={show[k] ? 'on' : 'ghost'} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}
          <button className="ghost" onClick={() => go('calibrate')}>Recalibrate</button>
          <button className="ghost" onClick={fs}>Full screen</button>
          <span className="badge">Detection: not loaded (Milestone 3)</span>
        </div>
      </CameraView>
    </div>
  );
}
