import { useEffect, useState } from 'react';
import { dbAll, dbPut, dbDelete } from '../storage/db.js';
import { CLASSES } from '../vision/classes.js';

export default function Settings() {
  const [model, setModel] = useState(null); const [err, setErr] = useState('');
  const refresh = async () => setModel((await dbAll('models')).find(m => m.id === 'ball') ?? null);
  useEffect(() => { refresh(); }, []);
  const upload = async e => {
    const f = e.target.files[0]; if (!f) return; setErr('');
    if (!f.name.endsWith('.onnx')) return setErr('Choose an .onnx file exported with ml/export.py.');
    await dbPut('models', { id: 'ball', name: f.name, size: f.size, blob: f, addedAt: Date.now() }); refresh();
  };
  return (
    <section className="page">
      <h2>Model management</h2>
      <p className="muted">The detector runs only if you install a model you trained. Nothing is bundled, and no accuracy is claimed until you validate your model on your own footage (see <code>ml/README.md</code>).</p>
      <p>Expected classes, in order: {CLASSES.join(', ')}</p>
      {model ? <p>Installed: <b>{model.name}</b> ({(model.size / 1e6).toFixed(1)} MB), stored on this device for offline use.</p> : <p>No model installed.</p>}
      <div className="row"><label className="filebtn">Choose .onnx file<input type="file" accept=".onnx" onChange={upload} hidden /></label>
        {model && <button className="ghost" onClick={async () => { await dbDelete('models', 'ball'); refresh(); }}>Remove model</button>}</div>
      {err && <p className="warn">{err}</p>}
    </section>
  );
}
