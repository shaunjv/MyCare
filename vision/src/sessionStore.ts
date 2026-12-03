import type { LocalSessionResult } from './boundary';

export const HISTORY_KEY = 'careguide.movement-history.v1';
export function isSession(value: unknown): value is LocalSessionResult {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  const counts = ['repetitions', 'pauses', 'trackingLossEvents', 'uncertainFrames', 'processedFrames'];
  return r.schema === 'careguide-local-demo-v1' &&
    typeof r.sessionId === 'string' && r.sessionId.length > 0 &&
    ['local-bird-dog-experiment','local-elbow-experiment'].includes(String(r.planId)) &&
    ['completed','interrupted','failed'].includes(String(r.outcome)) &&
    ['left','right'].includes(String(r.arm)) &&
    typeof r.reason === 'string' &&
    typeof r.startedAt === 'string' && Number.isFinite(Date.parse(r.startedAt)) &&
    typeof r.endedAt === 'string' && Number.isFinite(Date.parse(r.endedAt)) &&
    Date.parse(r.endedAt as string) >= Date.parse(r.startedAt as string) &&
    counts.every(k => typeof r[k] === 'number' && Number.isInteger(r[k]) && (r[k] as number) >= 0) &&
    (r.uncertainFrames as number) <= (r.processedFrames as number) &&
    (r.bestHoldSeconds === undefined || (typeof r.bestHoldSeconds === 'number' && Number.isFinite(r.bestHoldSeconds) && r.bestHoldSeconds >= 0));
}

export function readHistory(storage: Pick<Storage, 'getItem'>): LocalSessionResult[] {
  const raw = storage.getItem(HISTORY_KEY);
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isSession)) throw new Error('Stored history could not be read. Existing data has been preserved.');
  return data.sort((a,b) => Date.parse(b.endedAt)-Date.parse(a.endedAt));
}

export function saveSession(storage: Pick<Storage, 'getItem' | 'setItem'>, session: LocalSessionResult) {
  if (!isSession(session)) throw new Error('This file is not a supported movement summary.');
  const records = readHistory(storage);
  if (!records.some(r => r.sessionId === session.sessionId)) records.push(session);
  storage.setItem(HISTORY_KEY, JSON.stringify(records));
  return records.sort((a,b) => Date.parse(b.endedAt)-Date.parse(a.endedAt));
}

export function downloadSession(session: LocalSessionResult) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(session,null,2)], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url; link.download = `careguide-${session.sessionId}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
