import { useEffect, useState } from 'react';
import { dbAll, dbPut, dbDelete } from '../storage/db.js';
import { CLASSES } from '../vision/classes.js';

export default function Settings() {
  const [model, setModel] = useState(null); const [pose, setPose] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const refresh = async () => { const all = await dbAll('models'); setModel(all.find(m => m.id === 'ball') ?? null); setPose(all.find(m => m.id === 'pose') ?? null); };
  useEffect(() => { refresh(); }, []);
  const upload = async e => {
    const f = e.target.files[0]; if (!f) return; setErr('');
    if (!f.name.endsWith('.onnx')) return setErr('Choose an .onnx file exported with ml/export.py.');
    await dbPut('models', { id: 'ball', name: f.name, size: f.size, blob: f, addedAt: Date.now() }); refresh();
  };
  const POSE_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
  const savePose = async (blob, name) => { await dbPut('models', { id: 'pose', name, size: blob.size, blob, addedAt: Date.now() }); refresh(); };
  const download = async () => { setBusy(true); setErr(''); try { const r = await fetch(POSE_URL); if (!r.ok) throw new Error(`HTTP ${r.status}`); await savePose(await r.blob(), 'pose_landmarker_lite.task'); } catch (e) { setErr(`Download failed (${e.message}). Download the .task file on a computer and upload it below.`); } setBusy(false); };
  return (
    <section className="page">
      <h2>Model management</h2>
      <p className="muted">The detector runs only if you install a model you trained. Nothing is bundled, and no accuracy is claimed until you validate your model on your own footage (see <code>ml/README.md</code>).</p>
      <p>Expected classes, in order: {CLASSES.join(', ')}</p>
      {model ? <p>Installed: <b>{model.name}</b> ({(model.size / 1e6).toFixed(1)} MB), stored on this device for offline use.</p> : <p>No model installed.</p>}
      <div className="row"><label className="filebtn">Choose .onnx file<input type="file" accept=".onnx" onChange={upload} hidden /></label>
        {model && <button className="ghost" onClick={async () => { await dbDelete('models', 'ball'); refresh(); }}>Remove model</button>}</div>
      <h3>Pose model (batsman tracking)</h3>
      <p className="muted">MediaPipe Pose Landmarker (<code>.task</code>). Downloaded once from Google's public model storage, then kept on this device for offline use.</p>
      {pose ? <p>Installed: <b>{pose.name}</b> ({(pose.size / 1e6).toFixed(1)} MB)</p> : <p>Not installed. Without it the batsman, hands and feet are not tracked.</p>}
      <div className="row"><button onClick={download} disabled={busy}>{busy ? 'Downloading…' : 'Download pose model'}</button>
        <label className="filebtn ghostbtn">Upload .task<input type="file" accept=".task" hidden onChange={e => e.target.files[0] && savePose(e.target.files[0], e.target.files[0].name)} /></label>
        {pose && <button className="ghost" onClick={async () => { await dbDelete('models', 'pose'); refresh(); }}>Remove</button>}</div>
      <p className="muted">Offline note: the first AI start must happen once while online so the wasm runtimes are cached.</p>
      {err && <p className="warn">{err}</p>}
    </section>
  );
}
