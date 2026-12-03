import { useEffect, useState } from 'react';
import App from './App';
import History from './History';
import { readHistory, saveSession } from './sessionStore';
import type { LocalSessionResult } from './boundary';

export default function Workspace() {
  const [tab, setTab] = useState('movement');
  const [opened, setOpened] = useState(false);
  const [sessions, setSessions] = useState<LocalSessionResult[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<LocalSessionResult | null>(null);
  useEffect(() => {
    const refresh = () => {
      try {setSessions(readHistory(localStorage));}
      catch {setError('History is unavailable. Existing data is preserved. You can still download session summaries.');}
    };
    refresh(); window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  function remember(session: LocalSessionResult) {
    try {setSessions(saveSession(localStorage,session)); setPending(null); setError('');}
    catch {
      setPending(session);
      setError('Session could not be saved in this browser. Download your summary or retry saving.');
      throw new Error('Session could not be saved. Use Download summary to keep a copy.');
    }
  }
  return <>
    <header className="workspace-header">
      <a className="workspace-brand" href="./"><span>+</span>CareGuide <b>AI</b></a>
      <nav aria-label="CareGuide tools">
        <button aria-current={tab === 'movement' ? 'page' : undefined} onClick={() => setTab('movement')}>Movement</button>
        <button aria-current={tab === 'ocr' ? 'page' : undefined} onClick={() => {setOpened(true); setTab('ocr');}}>OCR documents</button>
        <button aria-current={tab === 'history' ? 'page' : undefined} onClick={() => setTab('history')}>History</button>
      </nav><span className="workspace-local">Local workspace</span>
    </header>
    {error && <div className="history-alert" role="alert">{error} {pending && <button className="secondary" onClick={() => {try {remember(pending);} catch { /* Error is displayed above. */ }}}>Retry save</button>}</div>}
    <div hidden={tab !== 'movement'}><App visible={tab === 'movement'} onSession={session => {try {remember(session);} catch { /* Keep the current session summary available. */ }}} /></div>
    {opened && <section hidden={tab !== 'ocr'} className="document-panel">
      <iframe title="OCR document review" src="/ocr/" />
    </section>}
    {tab === 'history' && <History sessions={sessions} onImport={remember} />}
  </>;
}
