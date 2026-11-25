import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RepetitionTracker, elbowAngle, inspectArm } from './tracking.ts';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

function hold(tracker: RepetitionTracker, angle: number, frames = 24) { for (let i = 0; i < frames; i++) tracker.update(angle); }

test('counts a whole cycle only, with no double count while holding either position', () => {
  const tracker = new RepetitionTracker();
  hold(tracker, 160); hold(tracker, 60); assert.equal(tracker.repetitions, 0);
  hold(tracker, 160); assert.equal(tracker.repetitions, 1);
  hold(tracker, 160); assert.equal(tracker.repetitions, 1);
  hold(tracker, 60); hold(tracker, 160); assert.equal(tracker.repetitions, 2);
});
test('tracking loss discards a partial cycle and requires fresh extension', () => {
  const tracker = new RepetitionTracker();
  hold(tracker, 160); hold(tracker, 60); tracker.update(null);
  hold(tracker, 160); assert.equal(tracker.repetitions, 0);
  hold(tracker, 60); hold(tracker, 160); assert.equal(tracker.repetitions, 1);
});
test('mid-range jitter cannot count a repetition', () => {
  const tracker = new RepetitionTracker(); hold(tracker, 160);
  for (let i = 0; i < 100; i++) tracker.update(i % 2 ? 110 : 100);
  hold(tracker, 160); assert.equal(tracker.repetitions, 0);
});
test('angle calculation corrects aspect ratio and rejects low visibility', () => {
  const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1, presence: 1 })) as NormalizedLandmark[];
  points[12] = { x: .25, y: .5, z: 0, visibility: 1 };
  points[14] = { x: .5, y: .5, z: 0, visibility: 1 };
  points[16] = { x: .75, y: 1, z: 0, visibility: 1 };
  assert.ok(Math.abs(elbowAngle(points, 'right', 1000, 500)! - 135) < .001);
  points[16].visibility = .1;
  assert.equal(elbowAngle(points, 'right', 1000, 500), null);
  assert.match(inspectArm(points, 'right', 1000, 500).reason, /right wrist visibility is 10%/);
  points[16].visibility = 1;
  points[16].x = NaN;
  assert.equal(elbowAngle(points, 'right', 1000, 500), null);
});
