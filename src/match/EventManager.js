import { makeEntry, TrackLog } from '../replay/EventTimeline.js';
import { analyseRunOut } from '../rules/RunOutEngine.js';
import { analyseStumping } from '../rules/StumpingEngine.js';
import { analyseNoBall } from '../rules/NoBallEngine.js';
import { analyseWide } from '../rules/WideEngine.js';
import { startDelivery } from './DeliveryManager.js';
import { analyseSpeed } from '../rules/SpeedEngine.js';
import { DeliveryDetector } from '../delivery/DeliveryDetector.js';
import { dbPut } from '../storage/db.js';

/** Runtime orchestrator: logs tracking data, watches for triggers, runs rule engines, captures clips.
 *  Every incident is a SUGGESTION awaiting the umpire's decision. */
export class EventManager {
  constructor(pipeline, getBuffer, onIncident) { this.p = pipeline; this.getBuffer = getBuffer; this.onIncident = onIncident; this.log = new TrackLog(40); this.pending = []; this.seen = 0; this.prevBall = 'searching'; this.c = {}; this.det = new DeliveryDetector(); this.pendingDelivery = false; this.onProposal = null; pipeline.onFrame = t => this.onFrame(t); }
  set(c) { this.c = { ...this.c, ...c }; }

  onFrame(t) {
    const p = this.p, entry = makeEntry(t, p); this.log.push(entry); this.detect(entry);
    const evs = p.wicketSnap.events; while (this.seen < evs.length) { const ev = evs[this.seen++]; this.pending.push({ due: t + 0.5, run: () => this.wicketIncident(ev) }); }
    const tr = p.track; if (tr.state === 'lost' && this.prevBall !== 'lost' && tr.hits >= 8) { const h = tr.history.slice(); this.pending.push({ due: t, run: () => this.ballIncident(h) }); } this.prevBall = tr.state;
    this.pending = this.pending.filter(j => { if (j.due <= t) { try { j.run(); } catch (e) { console.error(e); } return false; } return true; });
  }
  detect(entry) {
    const { mapper, ground } = this.c; if (!mapper?.ready) return;
    const a = mapper.groundToImage({ x: 0, y: 0 }), b = mapper.groundToImage({ x: 0, y: ground.pitchLength }), dir = Math.sign(a.x - b.x) || 1;
    for (const ev of this.det.update(entry, dir)) {
      if (ev.type === 'start') { this.pendingDelivery = true; this.onProposal?.({ type: 'start', t: ev.t }); continue; }
      const hist = this.p.track.history.filter(h => h.t >= ev.startT - 0.2 && h.t <= ev.t + 0.2), feet = this.log.slice(ev.startT - 1, ev.t).map(e => e.body?.feet.lAnkle?.g ?? e.body?.feet.rAnkle?.g).filter(Boolean).map(g => g.x).sort((x, y) => x - y);
      const speed = analyseSpeed({ ballHistory: hist, ground, mapper, opts: { lateral: feet.length ? feet[feet.length >> 1] : 0 } });
      this.onProposal?.({ type: 'end', t: ev.t, startT: ev.startT, speed });
    }
  }
  opts() { return { ground: this.c.ground, mapper: this.c.mapper }; }
  wicketIncident(ev) {
    const entries = this.log.slice(ev.t - 1.5, ev.t + 0.5), o = this.opts();
    const ro = analyseRunOut({ entries, wicketEvent: ev, ground: o.ground }), st = analyseStumping({ entries, wicketEvent: ev, ground: o.ground, mapper: o.mapper });
    const primary = st.suggestion === 'possible-stumping' ? st : ro; this.create(primary.type, ev.t, primary, [ro, st]);
  }
  ballIncident(h) {
    const o = this.opts(), entries = this.log.slice(h[0].t - 0.5, h.at(-1).t + 0.5);
    const nb = analyseNoBall({ ballHistory: h, entries, ground: o.ground, mapper: o.mapper, upright: this.c.match?.uprightRef, opts: { aspect: this.c.aspect } });
    const wd = analyseWide({ ballHistory: h, ground: o.ground, mapper: o.mapper });
    if (nb.suggestion === 'possible-no-ball') this.create('above-waist-no-ball', nb.tCross, nb);
    if (wd.suggestion === 'possible-wide') this.create('wide', wd.bounce.t, wd);
  }
  flag() { const t = performance.now() / 1000 - 1; return this.create('manual', t, { type: 'manual', suggestion: 'inconclusive', confidence: 0, observed: ['Flagged manually by the umpire'], inferred: [] }); }

  async create(type, t, analysis, extra = []) {
    const { match, ground, aspect } = this.c, { preSec = 3, postSec = 3 } = match.settings;
    const inc = { id: crypto.randomUUID(), matchId: match.id, delivery: match.deliveries.length + (this.pendingDelivery ? 1 : 0), type, t, analysis, extra, suggestion: analysis.suggestion, confidence: analysis.confidence ?? 0, ground: JSON.parse(JSON.stringify(ground)), aspect, decision: null, status: 'recording', createdAt: Date.now(), clipId: null, tStart: t - preSec, tEnd: t + postSec, track: [] };
    await dbPut('incidents', inc); this.onIncident?.(inc);
    setTimeout(() => this.finalize(inc), postSec * 1000 + 300); return inc;
  }
  async finalize(inc) {
    const buf = this.getBuffer?.(); inc.track = this.log.slice(inc.tStart, inc.tEnd);
    try {
      const segs = buf?.supported ? await buf.getRange(inc.tStart, inc.tEnd) : [];
      if (segs.length) { const clip = { id: crypto.randomUUID(), segments: segs, tStart: Math.max(inc.tStart, segs[0].t0), tEnd: Math.min(inc.tEnd, segs.at(-1).t1), fps: this.c.fps || 30 }; await dbPut('clips', clip); inc.clipId = clip.id; }
      else inc.note = buf?.supported ? 'No video segments covered this incident' : 'Video recording unsupported on this browser; tracking data only';
    } catch (e) { inc.note = `Clip capture failed: ${e.message}`; }
    inc.status = 'ready'; await dbPut('incidents', inc); this.onIncident?.(inc);
  }
  async newDelivery(sel, extra = {}) {
    const { match } = this.c; this.pendingDelivery = false;
    if (match.settings.saveAll && match.deliveries.length) await this.create('delivery', performance.now() / 1000 - 1.5, { type: 'delivery', suggestion: 'inconclusive', confidence: 0, observed: ['Saved because "save every delivery" is on'], inferred: [] });
    this.p.newDelivery?.(); this.seen = 0; this.prevBall = 'searching'; this.pending = [];
    const d = await startDelivery(match, sel); Object.assign(d, extra); return d;
  }
}
