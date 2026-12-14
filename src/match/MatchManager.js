import { dbPut, dbAll } from '../storage/db.js';
export const newMatch = groundId => ({ id: crypto.randomUUID(), name: 'Match 1', tournament: '', groundId, teamA: 'Team A', teamB: 'Team B', batters: [], bowlers: [], settings: { preSec: 3, postSec: 3, saveAll: false }, deliveries: [], uprightRef: null, createdAt: Date.now() });
export const saveMatch = m => dbPut('matches', m);
export async function latestMatch() { const all = await dbAll('matches'); return all.sort((a, b) => b.createdAt - a.createdAt)[0] ?? null; }
export async function incidentsFor(matchId) { return (await dbAll('incidents')).filter(i => i.matchId === matchId).sort((a, b) => a.createdAt - b.createdAt); }
