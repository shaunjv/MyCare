import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readHistory, saveSession, HISTORY_KEY, isSession } from './sessionStore.ts';

const session = {
  schema: 'careguide-local-demo-v1' as const, sessionId:'demo-1',
  planId:'local-bird-dog-experiment', planVersion:'demo-1',
  startedAt:'2026-12-03T10:00:00Z', endedAt:'2026-12-03T10:00:30Z',
  outcome:'completed' as const, repetitions:0, arm:'right' as const, pauses:0,
  trackingLossEvents:1, uncertainFrames:10, processedFrames:100,
  meanInferenceMs:42, evidenceSource:'automated-experimental-pose-estimate' as const,
  reason:'Completed test session', bestHoldSeconds:5,
};
function storage() {
  const data = new Map<string,string>();
  return {getItem:(key:string) => data.get(key) ?? null,
    setItem:(key:string,value:string) => {data.set(key,value);}};
}
test('persists a session and deduplicates imported downloads after reload', () => {
  const store = storage();
  assert.deepEqual(readHistory(store), []);
  saveSession(store,session);
  saveSession(store,session);
  assert.deepEqual(readHistory(store), [session]);
});
test('preserves older elbow exports and sorts failed sessions newest first', () => {
  const store = storage();
  const elbow = {...session, planId:'local-elbow-experiment', bestHoldSeconds:undefined};
  saveSession(store,elbow);
  const failed = {...session,sessionId:'demo-2',outcome:'failed' as const,endedAt:'2026-12-03T11:00:00Z'};
  saveSession(store,failed);
  assert.deepEqual(readHistory(store).map(s => s.sessionId), ['demo-2','demo-1']);
});
test('corrupt history and write failures preserve previous content', () => {
  const store = storage();
  store.setItem(HISTORY_KEY,'broken');
  assert.throws(() => saveSession(store,session));
  assert.equal(store.getItem(HISTORY_KEY),'broken');
  const full = {getItem:() => '[]', setItem:() => {throw new Error('Quota exceeded');}};
  assert.throws(() => saveSession(full,session),/Quota/);
});
test('rejects malformed imports and impossible reliability counts', () => {
  for (const invalid of [null, {}, {...session,processedFrames:1},
    {...session,bestHoldSeconds:-1}, {...session,endedAt:'invalid'},
    {...session,sessionId:''}, {...session,planId:'unknown'}]) {
    assert.equal(isSession(invalid),false);
  }
});
