import { useState } from 'react';
import App from './App';

export default function Workspace() {
  const [tab, setTab] = useState('movement');
  const [opened, setOpened] = useState(false);
  return <>
    <nav aria-label="CareGuide tools" style={{display:'flex', gap:12, padding:16, position:'sticky', top:0, zIndex:20, background:'#f4f8f5'}}>
      <button aria-pressed={tab === 'movement'} onClick={() => setTab('movement')}>Movement tracker</button>
      <button aria-pressed={tab === 'ocr'} onClick={() => {setOpened(true); setTab('ocr');}}>OCR documents</button>
    </nav>
    <div hidden={tab !== 'movement'}><App visible={tab === 'movement'} /></div>
    {opened && <section hidden={tab !== 'ocr'}>
      <iframe title="OCR document review" src="/ocr/" style={{width:'100%',height:'calc(100dvh - 90px)',border:0}} />
    </section>}
  </>;
}
