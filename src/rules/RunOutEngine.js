import { analyseBatsmanAtCrease } from './CreaseAnalysis.js';
/** Suggestion only. Whether the break counts as a run-out (vs bowled, hit wicket...) is the umpire's call. */
export function analyseRunOut({ entries, wicketEvent, ground, opts }) {
  const a = analyseBatsmanAtCrease(entries, wicketEvent.t, ground, opts);
  const suggestion = a.summary === 'out-evidence' ? 'possible-run-out' : a.summary === 'safe-evidence' ? 'likely-not-out' : 'inconclusive';
  const confidence = a.confidence * (wicketEvent.confidence ?? 0.5);
  return { type: 'run-out', suggestion, confidence, wicketBreakT: wicketEvent.t, observed: [`Wicket movement began at t=${wicketEvent.t.toFixed(2)}s (detected)`, ...a.observations], inferred: a.reasons, detail: a,
    caveat: 'The cause of the wicket break (run-out, bowled, hit wicket) is not determined by the AI.' };
}
