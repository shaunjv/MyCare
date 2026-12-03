import { useState } from 'react';
import type { LocalSessionResult } from './boundary';
import { downloadSession, isSession } from './sessionStore';

export default function History({sessions, onImport}: {
  sessions: LocalSessionResult[];
  onImport: (session: LocalSessionResult) => void;
}) {
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const visible = sessions.filter(s => filter === 'all' || s.planId === filter);
  return <main className="history-page">
    <div className="history-heading"><div><p className="eyebrow">YOUR MOVEMENT RECORD</p><h1>Session history</h1>
      <p className="subtitle">Saved on this browser and device. Import an earlier downloaded summary to add it here.</p></div>
      <label className="secondary import-button">Import summary<input type="file" accept=".json,application/json" onChange={async event => {
        const input = event.currentTarget, file = input.files?.[0];
        input.value = ''; if (!file) return;
        try {
          if (file.size > 512 * 1024) throw new Error('Choose a summary smaller than 512 KB.');
          const data: unknown = JSON.parse(await file.text());
          if (!isSession(data)) throw new Error('Choose a CareGuide movement summary JSON file.');
          onImport(data); setError('');
        } catch (e) {setError(e instanceof Error ? e.message : 'Import failed.');}
      }}/></label>
    </div>
    {error && <p className="history-alert" role="alert">{error}</p>}
    <div className="history-toolbar"><p>{visible.length} sessions</p><label>Exercise<select value={filter} onChange={e => setFilter(e.target.value)}>
      <option value="all">All exercises</option><option value="local-elbow-experiment">Elbow flexion</option><option value="local-bird-dog-experiment">Bird dog</option>
    </select></label></div>
    {!visible.length && <div className="history-empty"><h2>{sessions.length ? 'No sessions for this exercise' : 'Your first session starts here'}</h2>
      <p>Completed, stopped, and failed movement sessions appear here automatically.</p></div>}
    <div className="history-list">{visible.map(session => {
      const bird = session.planId === 'local-bird-dog-experiment';
      const reliable = session.processedFrames ? Math.round(100*(1-session.uncertainFrames/session.processedFrames)) : null;
      const duration = Math.round((Date.parse(session.endedAt)-Date.parse(session.startedAt))/1000);
      return <article className="history-card" key={session.sessionId}>
        <div className="history-card-top"><div><h2>{bird ? 'Bird dog' : 'Elbow flexion'}</h2><p>{new Date(session.endedAt).toLocaleString()} · {session.arm} arm</p></div>
          <span className={`outcome ${session.outcome}`}>{session.outcome}</span></div>
        <dl className="history-metrics">
          <div><dt>{bird ? 'Longest observed hold' : 'Repetitions'}</dt><dd>{bird ? `${session.bestHoldSeconds?.toFixed(1) ?? '—'} s` : session.repetitions}</dd></div>
          <div><dt>Session duration</dt><dd>{Math.floor(duration/60)}m {duration%60}s</dd></div>
          <div><dt>Reliable frames</dt><dd>{reliable === null ? '—' : `${reliable}%`}</dd></div>
          <div><dt>Tracking losses</dt><dd>{session.trackingLossEvents}</dd></div>
        </dl>
        <details><summary>Session details</summary><p>{session.reason}</p><p>{session.pauses} pauses · {session.processedFrames} frames · {session.meanInferenceMs ?? '—'} ms mean processing time</p>
          {bird && <p>Base detections · {session.basePositionDetections ?? 'Not recorded'}. Hold time includes pauses during brief tracking gaps.</p>}
          <p>Tracking reliability describes visible landmarks. It does not score clinical movement quality.</p>
        </details>
        <button className="secondary" onClick={() => downloadSession(session)}>Download summary</button>
      </article>;
    })}</div>
  </main>;
}
