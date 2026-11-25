import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

// These are inspectable experiment settings, not clinical movement targets.
export const EXPERIMENT = { extended: 145, bent: 75, visibility: 0.65, smoothing: 0.25, stableFrames: 5, frameInterval: 83 };
export const ARM = { left: [11, 13, 15], right: [12, 14, 16] } as const;
export type ArmSide = keyof typeof ARM;

export function inspectArm(points: NormalizedLandmark[], side: ArmSide, width: number, height: number): { angle: number | null; reason: string } {
  const [shoulder, elbow, wrist] = ARM[side].map(index => points[index]);
  const joints = [['shoulder', shoulder], ['elbow', elbow], ['wrist', wrist]] as const;
  for (const [name, point] of joints) {
    const label = `${side} ${name}`;
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return { angle: null, reason: `The model did not return a usable ${label} landmark.` };
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return { angle: null, reason: `The estimated ${label} is outside the camera frame.` };
    if (!Number.isFinite(point.visibility) || point.visibility < EXPERIMENT.visibility) return { angle: null, reason: `${label} visibility is ${Number.isFinite(point.visibility) ? Math.round(point.visibility * 100) + '%' : 'unavailable'}; counting requires at least ${Math.round(EXPERIMENT.visibility * 100)}%.` };
    if (point.presence !== undefined && (!Number.isFinite(point.presence) || point.presence < EXPERIMENT.visibility)) return { angle: null, reason: `${label} presence confidence is ${Number.isFinite(point.presence) ? Math.round(point.presence * 100) + '%' : 'unavailable'}; counting requires at least ${Math.round(EXPERIMENT.visibility * 100)}%.` };
  }
  // Correct for the video's aspect ratio before computing a 2D angle.
  const ax = (shoulder.x - elbow.x) * width, ay = (shoulder.y - elbow.y) * height;
  const bx = (wrist.x - elbow.x) * width, by = (wrist.y - elbow.y) * height;
  const denominator = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (!Number.isFinite(denominator) || denominator < 1) return { angle: null, reason: 'The estimated arm segments overlap or are too small to calculate an angle.' };
  return { angle: Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / denominator))) * 180 / Math.PI, reason: 'Selected arm landmarks passed the confidence checks.' };
}

export function elbowAngle(points: NormalizedLandmark[], side: ArmSide, width: number, height: number): number | null {
  return inspectArm(points, side, width, height).angle;
}

export class RepetitionTracker {
  angle: number | null = null;
  repetitions = 0;
  stable = 0;
  phase: 'seek-extension' | 'seek-bend' | 'seek-return' = 'seek-extension';

  resetTracking() { this.angle = null; this.stable = 0; this.phase = 'seek-extension'; }

  update(raw: number | null) {
    if (raw === null) { this.resetTracking(); return false; }
    this.angle = this.angle === null ? raw : this.angle + EXPERIMENT.smoothing * (raw - this.angle);
    this.stable += 1;
    if (this.stable < EXPERIMENT.stableFrames) return false;
    if (this.phase === 'seek-extension' && this.angle >= EXPERIMENT.extended) this.phase = 'seek-bend';
    else if (this.phase === 'seek-bend' && this.angle <= EXPERIMENT.bent) this.phase = 'seek-return';
    else if (this.phase === 'seek-return' && this.angle >= EXPERIMENT.extended) { this.repetitions += 1; this.phase = 'seek-bend'; }
    return true;
  }
}
