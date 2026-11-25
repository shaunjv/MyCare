# CareGuide AI movement lab

Shaun's standalone React camera app. It uses an existing MediaPipe Pose Landmarker model, not a trained CareGuide model. Shaun will implement further CV/model changes, training, experiments and evaluation himself with guidance; assistant implementation should focus on requested app/UI work. The existing landmark, angle and counting baseline is CV code. Elbow flexion here is a technical experiment and not treatment guidance.

After a session ends, the app displays its existing result: outcome, estimated repetitions, total elapsed time, arm, pauses, tracking loss, uncertain frames and mean model processing time. New summaries break total pauses into button pauses and automatic pauses caused by hiding the page; older downloads contain only the total, so their causes cannot be reconstructed. A page becoming hidden while already paused does not add another pause. The narrative describes recorded tracking events, not movement quality or count accuracy. Expand the full summary or download the same JSON. Reloading the page clears the in-memory result.

## Start locally (Windows PowerShell)

During `npm.cmd run dev`, the app consent checkbox is hidden and does not block starting a test. `npm.cmd run build` restores the checkbox and consent check for production. Browser camera permission is still required. Restore the checkbox before testing the final consent flow or using this prototype with participants beyond Shaun's development sessions.

Open a terminal and run:

```powershell
cd 'E:\shaun\projects\CareGuide AI\vision'
npm.cmd install
npm.cmd run dev
```

Open the localhost URL printed in the terminal, usually `http://localhost:5173`. `npm.cmd` avoids Windows PowerShell's npm script execution-policy issue. Node.js 22.12+ or 24+ is suitable. Dependencies and WASM are installed already in this workspace. `npm install` also copies MediaPipe's WASM files into `public/wasm`; don't edit those generated files.

Select the arm, read the consent box, and start. Allow browser camera access. The front-camera/webcam preview and overlay are mirrored together; rear-camera previews use the original orientation. Arm selection refers to your anatomical left or right, regardless of preview orientation. Use a consented side-view demonstration with the selected shoulder, elbow and wrist visible. Count begins after stable landmarks and a visible extension. Pause disables video tracks and discards the current partial movement. Stop records an interrupted result; Finish records a user-ended completed experiment. Neither button establishes clinical completion. Both stop every camera track.

The first session loads the model from Google's model hosting, so an internet connection is needed. WASM is served locally. Camera frames are processed in the browser and are not recorded by this app. MediaPipe's package privacy notice says the SDK may send performance/utilization metrics to Google; input video is processed on device. No plan or session is sent to a backend. The summary stays in memory until you download it or reload the page.

## How the code fits together

- `src/App.tsx`: camera lifecycle, model connection, overlays, screens and controls.
- `src/tracking.ts`: angle calculation, smoothing, confidence checks and repetition state machine. The angle uses 2D pixel coordinates; it is approximate and affected by camera view.
- `src/boundary.ts`: explicitly local mock input and summary format. This is not an agreed team API. Replace only this adapter when Chetan and Harshini agree the shared contract; don't send frames or live landmarks across it.
- `src/styles.css`: responsive layout and styling.

The inspectable experiment settings use 145° extension, 75° bend, a 0.65 landmark-confidence threshold, five consecutive valid frames and exponential smoothing. These are provisional counting settings, not medical targets. Loss of tracking or pause resets the partial cycle, so the next count requires a fresh full cycle. Processing is capped at about 12 frames per second on the main thread for this baseline. Inference time in the summary measures the model call, not full camera-to-display latency.

## App checks

```powershell
npm.cmd run build
npm.cmd test
```

The deterministic tests check full-cycle counting, jitter, tracking loss and angle geometry. They do not establish model accuracy. You should perform the consented camera and device checks yourself: permission denial, camera disconnect, pause/resume, stop/finish, arm leaving the frame, Android layout and camera access. A downloaded result includes outcome, repetitions, pauses, loss events, uncertain frames and mean inference time. Compare observed counts with manual counts and record false repetitions and full latency separately; these have not been measured.

## Android: private Tailscale access

Use the HTTPS URL printed by Tailscale Serve. Turn on Tailscale on your Android phone, connect to the same tailnet, and open that URL in Chrome. Keep the host computer awake and `npm.cmd run dev` running. Copy `.env.example` to `.env.local` and enter your Tailscale hostname for Vite's host checks.

You handle the account login and admin-console steps yourself. Install Tailscale on your computer and Android phone, sign them into the same private network, choose a non-sensitive computer name, and follow the official HTTPS setup prompts. HTTPS certificates publish computer/tailnet names in public certificate transparency logs; access through Serve remains limited to the tailnet.

Keep the app running locally. In a second terminal:

```powershell
tailscale serve --bg --https=8443 http://127.0.0.1:5173
```

Follow Tailscale's prompts to enable HTTPS if required. Open the printed full `https://…ts.net` URL on the Android phone with Tailscale connected. Use Serve for private access. If Vite rejects the hostname, restart the dev server with your exact hostname allowed:

```powershell
$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = 'your-computer.your-tailnet.ts.net'
npm.cmd run dev
```

Don't disable Vite's host checks globally. Camera permission requires HTTPS on the phone; plain HTTP to the computer's network IP is insufficient. To remove only this forwarding when finished: `tailscale serve --https=8443 off`. Port 8443 keeps this app separate from the computer's pre-existing Serve proxy on port 443. Android camera testing remains for you to perform.

Official references: [MediaPipe Web guide](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js), [MediaPipe package privacy notice](https://www.npmjs.com/package/@mediapipe/tasks-vision), [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve), [Tailscale HTTPS](https://tailscale.com/docs/how-to/set-up-https-certificates), [camera secure-context requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
