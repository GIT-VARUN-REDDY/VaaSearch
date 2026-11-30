/** Half-open [checkIn, checkOut): a stay ending on the 5th does not clash with one starting on the 5th. */
export interface Range {
  start: Date;
  end: Date;
}

export const isValidRange = (r: Range) =>
  !Number.isNaN(r.start.getTime()) && !Number.isNaN(r.end.getTime()) && r.end > r.start;

export const overlaps = (a: Range, b: Range) => a.start < b.end && b.start < a.end;

export function nights(r: Range): number {
  return Math.round((r.end.getTime() - r.start.getTime()) / 86_400_000);
}

/** Free units for a range given existing holds; never negative. */
export function unitsLeft(capacity: number, holds: Range[], want: Range): number {
  // Peak concurrent usage within `want`: sweep start/end events.
  const events: Array<[number, number]> = [];
  for (const h of holds) {
    if (!overlaps(h, want)) continue;
    events.push([Math.max(h.start.getTime(), want.start.getTime()), 1]);
    events.push([Math.min(h.end.getTime(), want.end.getTime()), -1]);
  }
  events.sort((x, y) => x[0] - y[0] || x[1] - y[1]); // ends before starts at same instant
  let cur = 0;
  let peak = 0;
  for (const [, d] of events) {
    cur += d;
    peak = Math.max(peak, cur);
  }
  return Math.max(0, capacity - peak);
}
