type Point = { x: number; y: number; visibility?: number };
export function inspectBird(points: Point[], left: boolean, aspect: number, holding = false) {
  const ids = left ? [15,13,11,24,26,28] : [16,14,12,23,25,27];
  const joints = ids.map(i => points[i]);
  const visible = (p: Point | undefined) => p && (p.visibility ?? 0) >= .65 &&
    p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
  // The opposite ankle and elbow may be obscured while kneeling.
  const baseIds = [ids[0], ids[2], ids[3], ids[4]];
  const project = (p: Point) => ({x:p.x * aspect, y:p.y});
  // Evaluate a visible supporting side even when the far knee is occluded.
  for (const support of [baseIds, [15,11,23,25], [16,12,24,26]]) {
    if (!support.every(i => visible(points[i]))) continue;
    const [hand, shoulder, hip, knee] = support.map(i => project(points[i]));
    const length = Math.hypot(shoulder.x-hip.x, shoulder.y-hip.y);
    if (length < .09 || Math.abs(shoulder.y-hip.y) > .68*length) continue;
    const grounded = (joint: Point, origin: Point, minDrop: number) =>
      joint.y-origin.y > minDrop*length && Math.abs(joint.x-origin.x) < .72*length;
    if (!grounded(hand,shoulder,.32) || !grounded(knee,hip,.2)) continue;
    // A second visible raised arm or leg rules out a resting base.
    const lifted = [[15,11],[16,12],[25,23],[26,24]].some(([end,start]) =>
      visible(points[end]) && visible(points[start]) && points[end].y-points[start].y < .15*length);
    if (!lifted) return {ids:support, extended:false, base:true};
  }
  if (!baseIds.every(i => visible(points[i]))) return null;
  const [w,s,h,k] = baseIds.map(i => project(points[i]));
  const dx = s.x-h.x, dy = s.y-h.y, scale = dx*dx+dy*dy;
  if (scale < .012 || Math.abs(dy) > Math.abs(dx)*.65) return null;
  const along = (p: Point, base: Point) => ((p.x-base.x)*dx+(p.y-base.y)*dy)/scale;
  const offset = (p: Point, base: Point) => Math.abs((p.x-base.x)*dy-(p.y-base.y)*dx)/scale;
  if (!joints.every(visible)) return null;
  const e = project(joints[1]), a = project(joints[5]);
  const extended = along(w,s) > .65 && along(e,s) > .22 && along(a,h) < (holding ? -.68 : -.8) && along(k,h) < (holding ? -.24 : -.3) &&
    offset(w,s) < .42 && offset(a,h) < (holding ? .65 : .5);
  return {ids, extended, base: false};
}

// Freeze during brief gaps. Credit only intervals bracketed by visible extension.
export class BirdHold {
  ms = 0;
  best = 0;
  active = false;
  private last: number | null = null;
  private gap: number | null = null;

  reset() {
    this.ms = 0;
    this.active = false;
    this.last = this.gap = null;
  }

  update(extended: boolean, base: boolean, now: number) {
    if (this.gap !== null && now - this.gap >= 750) this.reset();
    if (this.last !== null && now - this.last >= 750) this.reset();
    if (extended) {
      if (this.last !== null && now - this.last < 500) this.ms += now - this.last;
      this.best = Math.max(this.best, this.ms);
      this.last = now;
      this.gap = null;
      this.active = true;
    } else {
      this.last = null;
      this.gap ??= now;
      if (base && now - this.gap >= 300) this.reset();
    }
  }
}
