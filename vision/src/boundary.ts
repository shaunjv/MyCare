// Local demo boundary only. Replace this adapter when the team agrees its contract.
// Live landmarks and frames stay inside the camera feature.
export const mockInput = { label: 'Mock confirmed plan', planId: 'local-elbow-experiment', planVersion: 'demo-1', confirmed: true };
export type Outcome = 'completed' | 'interrupted' | 'failed';
export interface LocalSessionResult {
  schema: 'careguide-local-demo-v1';
  sessionId: string;
  planId: string;
  planVersion: string;
  startedAt: string;
  endedAt: string;
  outcome: Outcome;
  repetitions: number;
  bestHoldSeconds?: number;
  basePositionDetections?: number;
  arm: 'left' | 'right';
  pauses: number;
  // Optional for compatibility with older local demo downloads; pauses is still the total.
  userPauses?: number;
  automaticPauses?: number;
  trackingLossEvents: number;
  uncertainFrames: number;
  processedFrames: number;
  meanInferenceMs: number | null;
  evidenceSource: 'automated-experimental-pose-estimate';
  reason: string;
}
