import { makeEntry, TrackLog } from '../replay/EventTimeline.js';
import { analyseRunOut } from '../rules/RunOutEngine.js';
import { analyseStumping } from '../rules/StumpingEngine.js';
import { analyseNoBall } from '../rules/NoBallEngine.js';
import { analyseWide } from '../rules/WideEngine.js';
import { startDelivery } from './DeliveryManager.js';
import { dbPut } from '../storage/db.js';

/** Runtime orchestrator: logs tracking data, watches for triggers, runs rule engines, captures clips.
 *  Every incident is a SUGGESTION awaiting the umpire's decision. */
export class EventManager {
  constructor(pipeline, getBuffer, onIncident) { this.p = pipeline; this.getBuffer = getBuffer; this.onIncident = onIncident; this.log = new TrackLog(40); this.pending = []; this.seen = 0; this.prevBall = 'searching'; this.c = {}; pipeline.onFrame = t => this.onFrame(t); }
  set(c) { this.c = { ...this.c, ...c }; }

  onFrame(t) {
    const p = this.p; this.log.push(makeEntry(t, p));
    const evs = p.wicketSnap.events; while (this.seen < evs.length) { const ev = evs[this.seen++]; this.pending.push({ due: t + 0.5, run: () => this.wicketIncident(ev) }); }
    const tr = p.track; if (tr.state === 'lost' && this.prevBall !== 'lost' && tr.hits >= 8) { const h = tr.history.slice(); this.pending.push({ due: t, run: () => this.ballIncident(h) }); } this.prevBall = tr.state;
    this.pending = this.pending.filter(j => { if (j.due <= t) { try { j.run(); } catch (e) { console.error(e); } return false; } return true; });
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
    const inc = { id: crypto.randomUUID(), matchId: match.id, delivery: match.deliveries.length, type, t, analysis, extra, suggestion: analysis.suggestion, confidence: analysis.confidence ?? 0, ground: JSON.parse(JSON.stringify(ground)), aspect, decision: null, status: 'recording', createdAt: Date.now(), clipId: null, tStart: t - preSec, tEnd: t + postSec, track: [] };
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
  async newDelivery(sel) {
    const { match } = this.c;
    if (match.settings.saveAll && match.deliveries.length) await this.create('delivery', performance.now() / 1000 - 1.5, { type: 'delivery', suggestion: 'inconclusive', confidence: 0, observed: ['Saved because "save every delivery" is on'], inferred: [] });
    this.p.newDelivery?.(); this.seen = 0; this.prevBall = 'searching'; this.pending = [];
    return startDelivery(match, sel);
  }
}
