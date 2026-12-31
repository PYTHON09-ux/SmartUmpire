import { dbGet, dbPut } from '../storage/db.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { drawGroundOverlay } from '../components/overlay.js';
/** Runs on the camera phone: streams previews and status, answers the admin's requests. */
export class CameraHost {
  constructor(link, api) {
    this.link = link; this.api = api; this.off = link.on(m => this.onMsg(m)); this.timers = [setInterval(() => this.preview(), 250), setInterval(() => this.status(), 1000)];
    if (link.open) this.hello();
  }
  hello() { this.link.send({ t: 'hello', ground: this.api.getGround(), match: this.api.getMatch(), at: Date.now() }); this.status(); }
  status() { this.link.send({ t: 'status', ...this.api.getStatus() }); }
  frame(maxW, q) {
    const v = this.api.getVideo(); if (!v?.videoWidth) return null; const w = Math.min(maxW, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); return { c, w, h, toBlob: () => new Promise(r => c.toBlob(r, 'image/jpeg', q)) };
  }
  async preview() { if (!this.link.open || this.link.busy) return; const f = this.frame(640, 0.55); if (f) this.link.sendBlob({ kind: 'preview' }, await f.toBlob(), { lossy: true }); }
  async onMsg(m) {
    if (m.t === '_open') return this.hello();
    if (m.t === 'still') { const f = this.frame(1920, 0.92); if (f) this.link.sendBlob({ kind: 'still', w: f.w, h: f.h }, await f.toBlob()); }
    else if (m.t === 'calib') {
      const g = await this.api.onCalib(m.points); if (!g) return this.link.send({ t: 'calib-result', ok: false, reason: 'Those points do not form a valid pitch' });
      const f = this.frame(960, 0.85); if (f) { const mp = new CoordinateMapper(g); drawGroundOverlay(f.c.getContext('2d'), { x: 0, y: 0, w: f.w, h: f.h }, g, mp, { pitch: true, creases: true, wides: true, stumps: true }); this.link.send({ t: 'calib-result', ok: true }); this.link.sendBlob({ kind: 'calib-preview' }, await f.toBlob()); }
    }
    else if (m.t === 'cmd') this.api.onCommand(m);
    else if (m.t === 'getIncident') this.sendIncident(m.id);
    else if (m.t === 'decision') { const i = await dbGet('incidents', m.id); if (i) await dbPut('incidents', { ...i, decision: m.decision }); }
  }
  async sendIncident(id) {
    const inc = await dbGet('incidents', id); if (!inc) return this.link.send({ t: 'incident-missing', id });
    const clip = inc.clipId ? await dbGet('clips', inc.clipId) : null;
    this.link.send({ t: 'incident', incident: inc, clip: clip ? { id: clip.id, tStart: clip.tStart, tEnd: clip.tEnd, fps: clip.fps, segments: clip.segments.map(({ t0, t1, mime, blob }) => ({ t0, t1, mime, size: blob.size })) } : null });
    if (clip) for (let i = 0; i < clip.segments.length; i++) await this.link.sendBlob({ kind: 'segment', incidentId: id, index: i }, clip.segments[i].blob);
  }
  dispose() { this.off(); this.timers.forEach(clearInterval); }
}
