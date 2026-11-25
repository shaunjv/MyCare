import type { LocalSessionResult } from './boundary';

// Display the existing result only. No pose processing or accuracy scoring here.
export default function SessionSummary({ result, onDownload }: { result: LocalSessionResult; onDownload: () => void }) {
  const seconds = Math.max(0, Math.round((Date.parse(result.endedAt) - Date.parse(result.startedAt)) / 1000));
  const duration = `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const uncertainPercent = result.processedFrames > 0 ? Math.round(result.uncertainFrames / result.processedFrames * 100) : null;
  const observations = result.processedFrames === 0
    ? 'No camera frames were processed, so there is no tracking information to review.'
    : result.uncertainFrames === result.processedFrames
      ? 'No processed frames passed the tracking checks. The counter could not observe a reliable movement cycle.'
      : result.trackingLossEvents > 0
        ? `Tracking was lost ${result.trackingLossEvents} ${result.trackingLossEvents === 1 ? 'time' : 'times'}. Counting was suspended during uncertainty and each partial cycle was discarded.`
        : 'No tracking-loss events were recorded. Counting still waited for stable landmarks before starting.';

  return <section className="result-card session-summary" aria-label="Session summary" aria-live="polite">
    <div className="summary-heading">
      <div><p className="eyebrow">LOCAL SESSION SUMMARY</p><h2>Session {result.outcome}</h2><p>{result.reason}</p></div>
      <button className="secondary" onClick={onDownload}>Download summary ↓</button>
    </div>
    <dl className="summary-grid">
      <div><dt>Estimated repetitions</dt><dd>{result.repetitions}</dd></div>
      <div><dt>Total session time</dt><dd>{duration}</dd><small>Includes setup and pauses</small></div>
      <div><dt>Arm observed</dt><dd className="summary-arm">{result.arm}</dd></div>
      <div><dt>Total pauses</dt><dd>{result.pauses}</dd><small>{result.userPauses !== undefined && result.automaticPauses !== undefined ? `${result.userPauses} button pauses · ${result.automaticPauses} automatic pauses` : 'Pause causes were not recorded in this older summary'}</small></div>
      <div><dt>Tracking-loss events</dt><dd>{result.trackingLossEvents}</dd></div>
      <div><dt>Uncertain frames</dt><dd>{uncertainPercent === null ? 'Not available' : `${uncertainPercent}%`}</dd><small>{result.uncertainFrames} of {result.processedFrames} processed frames</small></div>
    </dl>
    <div className="summary-observations"><h3>What happened during this session</h3><p>{observations}</p><p>Uncertain frames include missing landmarks and the time spent reacquiring stable tracking.</p><p className="muted">These records describe tracking continuity. Repetition accuracy and exercise form have not been evaluated.</p></div>
    <div className="summary-timing"><p>Automatic pauses occur when you switch tabs, minimize the browser or otherwise hide this page. They are counted only if the session was running.</p><p><strong>Average model processing time:</strong> {result.meanInferenceMs === null ? 'Not available' : `${result.meanInferenceMs} ms per processed frame`}. This does not measure the full camera-to-screen delay.</p><p><strong>Session ended:</strong> {new Date(result.endedAt).toLocaleString()}</p></div>
    <details className="summary-details"><summary>View full recorded summary</summary><pre>{JSON.stringify(result, null, 2)}</pre></details>
  </section>;
}
