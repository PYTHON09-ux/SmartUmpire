const AGREE = { 'possible-run-out': 'out', 'possible-stumping': 'out', 'likely-not-out': 'not-out', 'possible-no-ball': 'no-ball', legal: 'legal', 'possible-wide': 'wide' };
export function computeAnalytics(incidents) {
  const byType = {}, byDecision = {}; let decided = 0, comparable = 0, agreed = 0, inconclusive = 0, confSum = 0;
  for (const i of incidents) {
    byType[i.type] = (byType[i.type] ?? 0) + 1; confSum += i.confidence ?? 0; if (i.suggestion === 'inconclusive') inconclusive++;
    if (i.decision) { decided++; byDecision[i.decision.value] = (byDecision[i.decision.value] ?? 0) + 1; const exp = AGREE[i.suggestion]; if (exp) { comparable++; if (exp === i.decision.value) agreed++; } }
  }
  return { total: incidents.length, decided, pending: incidents.length - decided, byType, byDecision, inconclusiveRate: incidents.length ? inconclusive / incidents.length : 0, avgConfidence: incidents.length ? confSum / incidents.length : 0, overrides: comparable - agreed, agreementRate: comparable ? agreed / comparable : null, comparable };
}
