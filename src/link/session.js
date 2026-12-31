import { useEffect, useState } from 'react';
import { dbPut } from '../storage/db.js';
/** One shared link per tab. Camera phone: role 'camera'. Admin device: role 'admin' (tracks remote state). */
export const session = { link: null, role: null, connected: false, hello: null, status: null, alerts: [], proposal: null, urls: {}, pending: {}, ready: {}, calib: null, fns: new Set() };
const bump = () => session.fns.forEach(f => f());
export const useSession = () => { const [, set] = useState(0); useEffect(() => { const f = () => set(n => n + 1); session.fns.add(f); return () => session.fns.delete(f); }, []); return session; };
const setUrl = (k, bytes) => { if (session.urls[k]) URL.revokeObjectURL(session.urls[k]); session.urls[k] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); };
export function attach(link, role) {
  session.link = link; session.role = role; session.connected = link.open; session.alerts = []; session.proposal = null;
  link.on(m => {
    if (m.t === '_open') session.connected = true; else if (m.t === '_close' || (m.t === '_state' && ['failed', 'closed', 'disconnected'].includes(m.state))) session.connected = false;
    if (role === 'admin') adminMsg(m); bump();
  });
}
async function adminMsg(m) {
  if (m.t === 'hello') session.hello = m;
  else if (m.t === 'status') session.status = m;
  else if (m.t === 'blob' && ['preview', 'still', 'calib-preview'].includes(m.meta.kind)) setUrl(m.meta.kind, m.bytes);
  else if (m.t === 'alert') session.alerts = [m.incident, ...session.alerts.filter(a => a.id !== m.incident.id)].slice(0, 30);
  else if (m.t === 'proposal') session.proposal = m.proposal; else if (m.t === 'proposal-clear') session.proposal = null;
  else if (m.t === 'calib-result') session.calib = m;
  else if (m.t === 'incident') { session.pending[m.incident.id] = { ...m, segs: [] }; if (!m.clip) { await dbPut('incidents', m.incident); session.ready[m.incident.id] = 'ready'; delete session.pending[m.incident.id]; } }
  else if (m.t === 'incident-missing') session.ready[m.id] = 'missing';
  else if (m.t === 'blob' && m.meta.kind === 'segment') {
    const p = session.pending[m.meta.incidentId]; if (!p) return; p.segs[m.meta.index] = { ...p.clip.segments[m.meta.index], blob: new Blob([m.bytes], { type: p.clip.segments[m.meta.index].mime }) };
    if (p.segs.filter(Boolean).length === p.clip.segments.length) { await dbPut('clips', { id: p.clip.id, tStart: p.clip.tStart, tEnd: p.clip.tEnd, fps: p.clip.fps, segments: p.segs.map(({ t0, t1, mime, blob }) => ({ t0, t1, mime, blob })) }); await dbPut('incidents', p.incident); session.ready[p.incident.id] = 'ready'; delete session.pending[p.incident.id]; }
  }
  bump();
}
