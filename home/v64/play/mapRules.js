// mapRules.js — จุดในเกม → จุดบนกระดาษแผนที่ · ตรรกะล้วน
import { MAP_MARKS, MAP_REGIONS } from '../ch1/configGuide.js';
import { hasTool } from '../ch1/mode.js';
import { MAP } from '../ch1/configGuide.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const hasMap = (g) => hasTool(g, MAP);
/** ที่ไม่มีบนกระดาษ = null */
export function onPaper(where, p) {
  const r = MAP_REGIONS[where];
  if (!r) return null;
  const [x, y, w, h] = r.box;
  return [x + clamp01((p.x - r.x0) / (r.x1 - r.x0)) * w, y + clamp01((p.z - r.z0) / (r.z1 - r.z0)) * h];
}
/** ของบนกระดาษ : { me, marks: [{ at, name }], camps: [{ at, kind }] } */
export function paperOf(g, where, at) {
  const marks = Object.entries(MAP_MARKS).flatMap(([id, list]) => list.map((m) => ({ at: onPaper(id, m), name: m.name })));
  const camps = g.placed.map((p) => ({ at: onPaper(p.map, p), kind: p.kind })).filter((c) => c.at);
  return { me: onPaper(where, at), marks, camps };
}
