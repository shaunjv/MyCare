import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { ARM, EXPERIMENT, RepetitionTracker, inspectArm, type ArmSide } from './tracking';
import { mockInput, type LocalSessionResult, type Outcome } from './boundary';
import SessionSummary from './SessionSummary';

import { BirdHold, inspectBird } from './birdDog';
const bird = new URLSearchParams(location.search).get('movement') === 'bird-dog';
type Status = 'preview' | 'idle' | 'loading' | 'running' | 'paused' | 'ended';
type Tracking = 'inactive' | 'warming' | 'lost' | 'ready';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
// Shaun's development sessions skip the app checkbox; production restores it.
const requiresConsent = !import.meta.env.DEV;

function drawArm(canvas: HTMLCanvasElement, video: HTMLVideoElement, points: NormalizedLandmark[], side: ArmSide, ids: readonly number[] = ARM[side]) {
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const arm = ids.map(i => points[i]);
  ctx.lineWidth = Math.max(4, canvas.width / 180); ctx.strokeStyle = '#8deac1';
  ctx.beginPath(); arm.forEach((p, i) => i ? ctx.lineTo(p.x * canvas.width, p.y * canvas.height) : ctx.moveTo(p.x * canvas.width, p.y * canvas.height)); ctx.stroke();
  arm.forEach(p => { ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, ctx.lineWidth * 1.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke(); });
}

function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError') return 'Camera permission was denied. Allow camera access in your browser settings, then try again.';
  if (name === 'NotFoundError') return 'No camera was found. Connect a camera or open this app on a camera-equipped device.';
  if (name === 'NotReadableError') return 'The camera is busy or unavailable. Close other camera apps and try again.';
  return 'The camera or pose model could not start. Check your connection and camera availability, then try again.';
}

export default function App({visible = true, onSession}: {visible?: boolean; onSession?: (session: LocalSessionResult) => void}) {
  const [status, setStatus] = useState<Status>('idle');
  const [tracking, setTracking] = useState<Tracking>('inactive');
  const [side, setSide] = useState<ArmSide>('right');
  const [cameraFacing, setCameraFacing] = useState('user');
  const [mirrorPreview, setMirrorPreview] = useState(true);
  const [consent, setConsent] = useState(false);
  const [angle, setAngle] = useState<number | null>(null);
  const [reps, setReps] = useState(0);
  const [message, setMessage] = useState('Position the camera, then start when you’re ready.');
  const [error, setError] = useState('');
  const [result, setResult] = useState<LocalSessionResult | null>(null);
  const hold = useRef(new BirdHold());
  const [voice,setVoice] = useState(true);
  const voiceEnabled = useRef(true);
  const cues = useRef({baseSince:0, announced:false, baseEntries:0, second:0});
  function silence() { if (bird) window.speechSynthesis?.cancel(); }
  function speak(words:string) {
    if (!bird || !voiceEnabled.current || !window.speechSynthesis) return;
    silence();
    const cue = new SpeechSynthesisUtterance(words);
    cue.lang = 'en-US'; window.speechSynthesis.speak(cue);
  }
  const [seconds,setSeconds] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<PoseLandmarker | null>(null);
  const trackerRef = useRef(new RepetitionTracker());
  const statusRef = useRef<Status>('idle');
  const generation = useRef(0);
  const frameRef = useRef(0);
  const sessionRef = useRef({ id: '', start: '', startMs: 0, pauses: 0, userPauses: 0, automaticPauses: 0, lost: 0, uncertain: 0, frames: 0, inferenceTotal: 0, wasLost: false });

  function updateStatus(next: Status) { statusRef.current = next; setStatus(next); }
  function clearOverlay() { const canvas = canvasRef.current; if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height); }
  function releaseCamera() {
    silence(); cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    clearOverlay();
  }
  function finish(outcome: Outcome, reason: string) {
    if (!['loading', 'running', 'paused'].includes(statusRef.current)) return;
    generation.current += 1;
    releaseCamera();
    const session = sessionRef.current;
    const completedResult: LocalSessionResult = { schema: 'careguide-local-demo-v1', sessionId: session.id, planId: bird ? 'local-bird-dog-experiment' : mockInput.planId, planVersion: mockInput.planVersion,
      startedAt: session.start, endedAt: new Date().toISOString(), outcome, repetitions: trackerRef.current.repetitions, arm: side,
      pauses: session.pauses, userPauses: session.userPauses, automaticPauses: session.automaticPauses,
      trackingLossEvents: session.lost, uncertainFrames: session.uncertain, processedFrames: session.frames,
      meanInferenceMs: session.frames ? Math.round(session.inferenceTotal / session.frames) : null,
      ...(bird ? {basePositionDetections: cues.current.baseEntries, bestHoldSeconds: hold.current.best / 1000} : {}),
      evidenceSource: 'automated-experimental-pose-estimate', reason };
    setResult(completedResult); onSession?.(completedResult);
    updateStatus('ended'); setTracking('inactive'); setAngle(null); setMessage(reason);
  }

  function pause(source: 'user' | 'automatic' = 'user') {
    if (statusRef.current !== 'running') return;
    silence(); cues.current.baseSince = 0; hold.current.reset(); setSeconds(0); cues.current.second = 0;
    updateStatus('paused'); cancelAnimationFrame(frameRef.current);
    streamRef.current?.getVideoTracks().forEach(track => { track.enabled = false; });
    trackerRef.current.resetTracking(); clearOverlay(); setAngle(null); setTracking('inactive');
    sessionRef.current.pauses += 1;
    if (source === 'user') sessionRef.current.userPauses += 1;
    else sessionRef.current.automaticPauses += 1;
    setMessage(source === 'automatic'
      ? 'Automatically paused because the page became inactive. Press Resume when you return.'
      : 'Paused using the button. Resume to reacquire the arm and begin a fresh movement cycle.');
  }

  function runFrames(token: number, arm: ArmSide) {
    let previousVideoTime = -1, lastInference = 0;
    function frame(now: number) {
      if (token !== generation.current || statusRef.current !== 'running') return;
      const video = videoRef.current, model = modelRef.current;
      if (video && model && video.readyState >= 2 && video.currentTime !== previousVideoTime && now - lastInference >= EXPERIMENT.frameInterval) {
        previousVideoTime = video.currentTime; lastInference = now;
        try {
          const before = performance.now();
          const output = model.detectForVideo(video, now);
          const duration = performance.now() - before;
          const session = sessionRef.current;
          session.frames += 1; session.inferenceTotal += duration;
          const points = output.landmarks[0];
          if (bird) {
            const pose = inspectBird(points ?? [], arm === 'left', video.videoWidth / video.videoHeight, hold.current.active);
            const timer = hold.current;
            const cue = cues.current;
            timer.update(!!pose?.extended, !!pose?.base, now);
            const second = Math.floor(timer.ms/1000);
            if (second > cue.second) speak(String(second));
            cue.second = second;
            setSeconds(timer.ms/1000);
            if (pose?.base) {
              if (!cue.baseSince) cue.baseSince = now;
              if (!cue.announced && now - cue.baseSince >= 300) {
                cue.announced = true; cue.baseEntries++; speak('Base position detected');
              }
            } else {
              cue.baseSince = 0;
              if (pose?.extended) cue.announced = false;
            }
            if (!pose) {
              if (!session.wasLost) session.lost++;
              session.wasLost = true; session.uncertain++;
              clearOverlay(); setTracking('lost'); setMessage('Timer paused. Show the selected arm, opposite leg and horizontal torso.');
            } else {
              session.wasLost = false; setTracking('ready');
              if (canvasRef.current) drawArm(canvasRef.current, video, points, arm, pose.ids);
              setMessage(pose.base ? 'Base position detected. Ready for the opposite arm and leg extension.'
                : pose.extended ? 'Opposite arm and leg extension detected.'
                : timer.active ? 'Hold timer paused briefly. Return to extension to continue.' : 'Waiting for the selected arm and opposite leg to extend together.');
            }
            frameRef.current = requestAnimationFrame(frame); return;
          }
          const observation = points ? inspectArm(points, arm, video.videoWidth, video.videoHeight) : { angle: null, reason: 'No person detected. Move farther back so more of your body is visible, with only one person in frame.' };
          const raw = observation.angle;
          const reliable = trackerRef.current.update(raw);
          if (raw === null) {
            if (!session.wasLost) session.lost += 1;
            session.wasLost = true; session.uncertain += 1;
            setTracking('lost'); setAngle(null); clearOverlay();
            const opposite = arm === 'left' ? 'right' : 'left';
            const otherArmVisible = points && inspectArm(points, opposite, video.videoWidth, video.videoHeight).angle !== null;
            setMessage(`Counting suspended: ${observation.reason}${otherArmVisible ? ` The ${opposite} arm is trackable; check that the selected arm is your anatomical ${arm} arm.` : ''}`);
          } else if (!reliable) {
            session.uncertain += 1; setTracking('warming'); setAngle(null); clearOverlay();
            setMessage('Reacquiring your arm. Hold a clear side view for a moment.');
          } else {
            session.wasLost = false; setTracking('ready'); setAngle(Math.round(trackerRef.current.angle!)); setReps(trackerRef.current.repetitions);
            if (canvasRef.current) drawArm(canvasRef.current, video, points, arm);
            const phase = trackerRef.current.phase;
            setMessage(phase === 'seek-extension' ? 'Counter is waiting for a visible extended-arm position.' : phase === 'seek-bend' ? 'Extended position detected. Counter is waiting for a bend.' : 'Bend detected. Counter is waiting for a return to extension.');
          }
        } catch {
          setError('Pose processing stopped unexpectedly. Restart the session to try again.');
          finish('failed', 'Pose processing failed.'); return;
        }
      }
      frameRef.current = requestAnimationFrame(frame);
    }
    frameRef.current = requestAnimationFrame(frame);
  }

  function closePreview(reason: string) {
    generation.current++; releaseCamera(); updateStatus('idle'); setMessage(reason);
  }

  function beginSession() {
    if (statusRef.current !== 'preview') return;
    sessionRef.current = { id: crypto.randomUUID(), start: new Date().toISOString(), startMs: Date.now(), pauses: 0, userPauses: 0, automaticPauses: 0, lost: 0, uncertain: 0, frames: 0, inferenceTotal: 0, wasLost: false };
    speak('Session started');
    updateStatus('running'); setTracking('warming'); runFrames(generation.current, side);
  }

  async function openPreview() {
    if ((requiresConsent && !consent) || !mockInput.confirmed || !['idle', 'ended'].includes(statusRef.current)) return;
    const token = ++generation.current;
    cues.current = {baseSince:0, announced:false, baseEntries:0, second:0};
    hold.current = new BirdHold(); setSeconds(0);
    trackerRef.current = new RepetitionTracker();
    setError(''); setResult(null); setReps(0); setAngle(null); setElapsed(0); setTracking('inactive'); updateStatus('loading');
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('insecure-context');
      setMessage('Requesting camera permission…');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: cameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (token !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      const actualFacing = stream.getVideoTracks()[0]?.getSettings().facingMode;
      setMirrorPreview(actualFacing === 'user' || (!actualFacing && cameraFacing === 'user'));
      stream.getVideoTracks().forEach(track => { track.onended = () => { if (['preview','loading'].includes(statusRef.current)) closePreview('Camera disconnected. Turn it on again.'); else finish('failed', 'Camera disconnected.'); }; });
      videoRef.current!.srcObject = stream;
      await videoRef.current!.play();
      if (token !== generation.current) return;
      setMessage('Loading the pose model. The first load needs an internet connection…');
      if (!modelRef.current) {
        const fileset = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}wasm`);
        if (token !== generation.current) return;
        const model = await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.6, minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6, outputSegmentationMasks: false });
        if (token !== generation.current) { model.close(); return; }
        modelRef.current = model;
      }
      if (token !== generation.current) return;
      updateStatus('preview'); setMessage('Camera preview is on. Get into position, then select Start session.');
    } catch (cause) {
      if (token !== generation.current) return;
      const reason = cause instanceof Error && cause.message === 'insecure-context' ? 'Camera access needs localhost or HTTPS. For phone testing, use the Tailscale HTTPS setup in the README.' : cameraError(cause);
      setError(reason); closePreview(reason);
    }
  }

  function resume() {
    if (statusRef.current !== 'paused') return;
    streamRef.current?.getVideoTracks().forEach(track => { track.enabled = true; });
    updateStatus('running'); setTracking('warming'); runFrames(generation.current, side);
  }

  useEffect(() => {
    const timer = window.setInterval(() => { if (['running', 'paused'].includes(statusRef.current)) setElapsed(Math.floor((Date.now() - sessionRef.current.startMs) / 1000)); }, 1000);
    const visibility = () => { if (document.hidden) { if (['preview','loading'].includes(statusRef.current)) closePreview('Camera preview closed when the page became inactive.'); else pause('automatic'); } };
    document.addEventListener('visibilitychange', visibility);
    return () => { generation.current += 1; releaseCamera(); modelRef.current?.close(); modelRef.current = null; clearInterval(timer); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  useEffect(() => {
    if (visible) return;
    if (['preview', 'loading'].includes(statusRef.current)) closePreview('Camera preview closed when switching tools.');
    else pause('automatic');
  }, [visible]);

  function downloadResult() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `careguide-${result.sessionId}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const active = ['preview','running', 'paused', 'loading'].includes(status);
  const time = `${Math.floor(elapsed / 60).toString().padStart(2, '0')}:${(elapsed % 60).toString().padStart(2, '0')}`;
  const trackingLabel = { inactive: 'Camera inactive', warming: 'Finding your arm', lost: 'Tracking lost', ready: 'Arm tracked' }[tracking];

  return <div className="app">
    <header className="topbar"><a className="brand" href="./"><span className="brand-mark">+</span><span>CareGuide <b>AI</b></span></a><span className="lab-label">MOVEMENT LAB <span>01</span></span><span className="prototype">Standalone prototype</span></header>
    <main>
      <div className="intro"><div><p className="eyebrow">SHAUN’S CAMERA WORKSPACE</p><h1>A clearer view of movement.</h1><p className="subtitle">{bird ? 'Bird dog · diagonal-view hold experiment' : 'Elbow flexion · side-view tracking experiment'} · {!active && <a href={bird ? '?' : '?movement=bird-dog'}>{bird ? 'Switch to elbow flexion' : 'Try bird dog'}</a>}</p></div><span className="plan-chip"><span className="dot"/> {mockInput.label}</span></div>
      <div className="notice"><span aria-hidden="true">ⓘ</span><p>This experiment estimates movement from camera landmarks. It has not been clinically validated and does not provide treatment guidance.</p></div>
      <div className="workspace">
        <section className="camera-card" aria-label="Live camera">
          <div className="card-heading"><h2>Camera view</h2><span className={`tracking-pill ${tracking}`}><span className="dot"/>{status === 'preview' ? 'Preview only' : bird && tracking === 'ready' ? 'Limb pair tracked' : trackingLabel}</span></div>
          <div className="controls" style={{flexWrap:"wrap"}}>
            {bird && <button className="secondary" disabled={!window.speechSynthesis} aria-pressed={voice} onClick={() => {
              voiceEnabled.current = !voice; setVoice(!voice);
              if (voice) silence(); else speak('Voice on');
            }}>{!window.speechSynthesis ? 'Voice unavailable' : voice ? 'Voice on' : 'Voice off'}</button>}
            {bird && <strong>Current hold · {seconds.toFixed(1)} s</strong>}
            {!active && <button className="primary" onClick={openPreview} disabled={requiresConsent && !consent}>▶ Turn on camera</button>}
            {status === 'loading' && <button className="primary" disabled>Preparing camera…</button>}
            {status === 'running' && <button className="primary" onClick={() => pause('user')}>Ⅱ Pause</button>}
            {status === 'paused' && <button className="primary" onClick={resume}>▶ Resume</button>}
            {status === 'preview' && <button className="primary" onClick={beginSession}>Start session</button>}
            {['preview','loading'].includes(status) && <button className="secondary" onClick={() => closePreview('Camera off.')}>Turn off camera</button>}
            {['running','paused'].includes(status) && <button className="secondary" onClick={() => finish('interrupted', 'Stopped by the user before completion.')}>Stop</button>}
            {(status === 'running' || status === 'paused') && <button className="text-button" onClick={() => finish('completed', 'The user ended the tracking experiment as complete.')}>Finish session ↗</button>}
          </div>
          <div className={`camera-stage${mirrorPreview ? ' mirrored' : ''}`}>
            <video ref={videoRef} autoPlay playsInline muted aria-label="Live camera preview"/>
            <canvas ref={canvasRef} aria-hidden="true"/>
            {!active && <div className="camera-empty"><div className="camera-icon">▣</div><h3>Your movement, in view</h3><p>{bird ? 'Start on hands and knees. Place the camera diagonally to your side with your whole body visible.' : 'Place your camera at your side with shoulder, elbow and wrist visible.'}</p></div>}
            {status === 'paused' && <div className="paused-overlay"><span>Ⅱ</span><strong>Session paused</strong><p>Camera frames are disabled while paused.</p></div>}
            <div className="view-tag">{bird ? 'DIAGONAL VIEW' : 'SIDE VIEW'} <span>·</span> {side.toUpperCase()} ARM {bird && (side === 'left' ? '+ RIGHT LEG' : '+ LEFT LEG')}</div>
            <span className="timer">{time}</span>
          </div>
          <div className="feedback" aria-live="polite"><span className={`feedback-dot ${tracking}`}/><p>{message}</p></div>
          {error && <div className="error" role="alert">{error}</div>}
        </section>
        <aside className="insight-column">
          {bird ? <section className="metrics-card"><h2>Current hold</h2><div className="angle-value">{seconds.toFixed(1)} s</div><p>Longest observed hold · {(hold.current.best/1000).toFixed(1)} s</p></section> : <section className="metrics-card"><p className="eyebrow">LIVE OBSERVATIONS</p><div className="angle-value">{angle ?? '—'}<span>°</span></div><p className="metric-caption">Approximate elbow angle</p><div className="metric-line"><div><span className="count">{reps.toString().padStart(2, '0')}</span><p>Estimated repetitions</p></div><span className="metric-symbol">↻</span></div><p className="muted">One count follows an extension → bend → extension cycle. Counts pause when tracking is uncertain.</p></section>}
          <section className="setup-card">
            <h2>Before you begin</h2>
            <ol><li><span>01</span>{bird ? 'Use a diagonal view from the side.' : 'Use a clear side view in a well-lit space.'}</li><li><span>02</span>{bird ? 'Keep the selected arm and opposite leg visible.' : 'Keep the selected arm fully inside the frame.'}</li><li><span>03</span>Use only a consented demonstration.</li></ol>
            <label className="select-label" htmlFor="arm">Arm to observe</label>
            <select id="arm" value={side} disabled={active} onChange={event => setSide(event.target.value as ArmSide)}><option value="right">Right arm</option><option value="left">Left arm</option></select>
            <label className="select-label camera-select" htmlFor="camera">Preferred camera</label>
            <select id="camera" value={cameraFacing} disabled={active} onChange={event => setCameraFacing(event.target.value)}><option value="user">Front camera / webcam</option><option value="environment">Rear camera</option></select>
            <p className="privacy">Frames are processed in this browser. The app does not record video. MediaPipe may send performance and usage metrics to Google.</p>
            {requiresConsent && <label className="consent"><input type="checkbox" checked={consent} disabled={active} onChange={event => setConsent(event.target.checked)}/><span>I understand the data handling above and consent to camera use for this experiment.</span></label>}
          </section>
        </aside>
      </div>
      {result && bird && <section className="result-card"><h2>Session {result.outcome}</h2><p>Longest observed hold · {(hold.current.best/1000).toFixed(1)} s</p><button onClick={downloadResult}>Download summary</button></section>}
      {result && !bird && <SessionSummary result={result} onDownload={downloadResult} />}
      <footer><span>CareGuide AI · M1 camera baseline</span><span>Experimental estimates · No video storage</span></footer>
    </main>
  </div>;
}
