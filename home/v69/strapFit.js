// strapFit.js — สายบ่าแนบผิวเสื้อที่ใส่อยู่ (ตรรกะล้วน ไม่รู้จัก three/DOM) : วางแนวสายบนผิวจริง ทุกจุดยืมน้ำหนักกระดูกของผิวใต้มัน สายจึงขยับไปกับอกและไหล่
// คืน array แบบสามเหลี่ยมแยกจุดเหมือนผิวตัวเรา · กระดูกหมายเลข pack = ตัวเป้ (ปลายสายสองข้างเย็บติดเป้)
import { STRAP_PATH as PATH, STRAP_SIZE as SIZE } from './configPackFit.js';
import { add, blendWeights, cast, cross, dot, lerp3, topFour, unit } from './bodyShell.js';

const RAD = Math.PI / 180;

/** รังสีตามแนวสาย [จุดในตัว, ทิศออก] จากก้นเป้ถึงหัวเป้ (หน่วยเมตร) */
function rays(side) {
  const { ribs, ribAxis, chest, chestOut, over, axis } = PATH;
  const list = [
    ...ribs.map(([deg, y]) => [[ribAxis[0], y, ribAxis[1]], [Math.sin(deg * RAD), 0, -Math.cos(deg * RAD)]]),
    ...chest.map(([x, y]) => [[x, y, 0], unit([chestOut, 0, 1])]),
    ...over.map((deg) => [axis, [0, Math.sin(deg * RAD), Math.cos(deg * RAD)]]),
  ];
  return list.map(([o, d]) => [[o[0] * side, o[1], o[2]], [d[0] * side, d[1], d[2]]]);
}

/** จุดบนเส้นห่างเท่ากันราว step */
function evenly(path, step) {
  const at = [0]; path.slice(1).forEach((p, i) => at.push(at[i] + Math.hypot(...add(p, path[i], -1))));
  const total = at[at.length - 1], n = Math.max(2, Math.round(total / step)), out = [];
  for (let i = 0, k = 0; i <= n; i++) {
    const want = (total * i) / n;
    while (k < path.length - 2 && at[k + 1] < want) k++;
    out.push(lerp3(path[k], path[k + 1], (want - at[k]) / (at[k + 1] - at[k] || 1)));
  }
  return out;
}
const relax = (path) => path.map((p, i) => (i && i < path.length - 1 ? lerp3(p, lerp3(path[i - 1], path[i + 1], 0.5), 0.5) : p));

/** แนวกลางสาย : [{ q, n (ออกจากผิว), s (ข้างสาย), d (ตามสาย) }] หน่วยเกม */
function spine(shell, skin, side, unitLen) {
  const reach = PATH.reach * unitLen, hits = [];
  for (const [o, d] of rays(side)) { const c = o.map((v) => v * unitLen), hit = cast(shell, skin, add(c, d, reach), d.map((v) => -v), reach); if (hit) hits.push(hit.p); }
  if (hits.length < 4) return null;
  const path = relax(relax(evenly(hits, PATH.step * unitLen))), top = PATH.axis[1] * unitLen, z = PATH.ribAxis[1] * unitLen;
  const line = path.map((q, i) => {
    const d = unit(add(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)], -1));
    const out = [q[0] * (q[1] > top ? 0.3 : 0.6), Math.max(0, (q[1] - top) * 2.2), q[2] - z], n = unit(add(out, d, -dot(out, d)));
    return { q, d, n, s: cross(d, n) };
  });
  return lean(line, shell, skin, unitLen);
}

/** เอียงสายตามลาดไหล่ : เทียบผิวใต้ขอบซ้ายกับขอบขวาของสาย แล้วเกลี่ยกับวงข้าง ๆ */
function lean(line, shell, skin, unitLen) {
  const half = (SIZE.pad[0] / 2) * unitLen, probe = PATH.probe * unitLen;
  const depth = ({ q, n, s }, j) => { const hit = cast(shell, skin, add(add(q, s, j * half), n, probe), n.map((v) => -v), probe * 2); return hit && dot(add(hit.p, q, -1), n); };
  const slope = line.map((l) => { const a = depth(l, -1), b = depth(l, 1); const rise = a === null ? b : b === null ? -a : (b - a) / 2;
    return Math.max(-PATH.tilt, Math.min(PATH.tilt, (rise ?? 0) / half)); });
  return line.map((l, i) => {
    const k = (slope[Math.max(0, i - 1)] + 2 * slope[i] + slope[Math.min(line.length - 1, i + 1)]) / 4, s = unit(add(l.s, l.n, k));
    return { ...l, s, n: cross(s, l.d) };
  });
}
/** ทิศผิวของท่อนจาก a ถึง b ที่ใกล้ n ที่สุด */
const across = (a, b, n) => { const d = unit(add(b, a, -1)); return unit(add(n, d, -dot(n, d))); };

/** สายกว้าง wide วางบนผิว : ต่อวงมีสามจุดขวางสาย { p, w } · สายตึง จึงข้ามแอ่งแทนที่จะยุบตาม */
function lay(line, shell, skin, wide, unitLen) {
  const probe = PATH.probe * unitLen, bend = PATH.bend * unitLen;
  const rows = line.map(({ q, n, s }) => {
    const three = [-1, 0, 1].map((j) => { const p = add(q, s, (j * wide) / 2), hit = cast(shell, skin, add(p, n, probe), n.map((v) => -v), probe * 2); return { p, h: hit ? dot(add(hit.p, p, -1), n) : null, w: hit?.w }; });
    const seen = three.filter((c) => c.w), mid = three[1].w ? three[1] : seen[0];
    if (!mid) return null;
    return three.map((c) => ({ p: c.p, w: c.w ?? mid.w, h: Math.max(mid.h - bend, Math.min(mid.h + bend, c.h ?? mid.h)) }));
  });
  if (!mend(rows, line, wide)) return null;
  for (let pass = 0; pass < 2; pass++) taut(rows);
  return rows.map((r, i) => r.map((c) => ({ p: add(c.p, line[i].n, c.h + PATH.gap * unitLen), w: c.w })));
}
/** วงที่ยิงไม่โดนผิว (รอยต่อเสื้อ) ยืมความสูงและกระดูกจากวงใกล้สุดที่โดน · ไม่โดนเลย = false */
function mend(rows, line, wide) {
  const good = rows.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
  if (!good.length) return false;
  const from = rows.slice();
  rows.forEach((r, i) => {
    if (r) return;
    const near = from[good.reduce((m, g) => (Math.abs(g - i) < Math.abs(m - i) ? g : m))];
    rows[i] = near.map((c, j) => ({ ...c, p: add(line[i].q, line[i].s, ((j - 1) * wide) / 2) }));
  });
  return true;
}
function taut(rows) {
  const before = rows.map((r) => r.map((c) => ({ h: c.h, w: c.w })));
  for (let i = 1; i < rows.length - 1; i++) for (let j = 0; j < 3; j++) {
    const a = before[i - 1][j], b = before[i][j], c = before[i + 1][j];
    rows[i][j].h = Math.max(b.h, (a.h + c.h) / 2);
    rows[i][j].w = blendWeights([[a.w, 0.25], [b.w, 0.5], [c.w, 0.25]]);
  }
}

/** ตัวเก็บสามเหลี่ยม */
function mesh() {
  const out = { pos: [], idx: [], w: [], col: [] };
  const put = (v, c) => { const t = topFour(v.w); out.pos.push(...v.p); out.idx.push(...t.idx); out.w.push(...t.w); out.col.push(...c); };
  out.quad = (a, b, c, d, color) => [a, b, c, a, c, d].forEach((v) => put(v, color));
  return out;
}
const shade = ([dark, pale], i) => lerp3(dark, pale, 0.42 + 0.2 * Math.sin(i * 2.3) + 0.12 * Math.sin(i * 5.1));

/** ท่อนสายหน้าตัดสี่เหลี่ยม : rows จาก lay · size = [กว้าง หนา ยก] */
function strip(out, rows, normals, [, thick, lift], colors) {
  const rings = rows.map((r, i) => {
    const up = (c, k) => ({ p: add(c.p, normals[i], k), w: c.w });
    return [up(r[0], lift), up(r[1], lift), up(r[2], lift), up(r[2], lift + thick * 0.75), up(r[1], lift + thick), up(r[0], lift + thick * 0.75)];
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 6; k++) { const m = (k + 1) % 6; out.quad(rings[i][k], rings[i + 1][k], rings[i + 1][m], rings[i][m], shade(colors, i + (k > 2 ? 0.4 : 0))); }
  const first = rings[0], last = rings[rings.length - 1];
  for (const [r, a, b, c, d] of [[first, 0, 1, 4, 5], [first, 1, 2, 3, 4], [last, 5, 4, 1, 0], [last, 4, 3, 2, 1]]) out.quad(r[a], r[b], r[c], r[d], shade(colors, 0));
}

/** ปลายสายที่เย็บกับเป้ : สามจุดขวางสาย เกาะกระดูก pack ล้วน */
const sewn = (p, s, wide, pack) => [-1, 0, 1].map((j) => ({ p: add(p, s, (j * wide) / 2), w: new Map([[pack, 1]]) }));
const tie = (row, pack) => row.map((c) => ({ p: c.p, w: blendWeights([[c.w, 1 - PATH.blend], [new Map([[pack, 1]]), PATH.blend]]) }));

function oneSide(out, shell, skin, side, k, pack, colors) {
  const line = spine(shell, skin, side, k), size = Object.fromEntries(Object.entries(SIZE).map(([id, v]) => [id, v.map((n) => n * k)]));
  if (!line) return false;
  const cut = Math.max(1, line.findIndex(({ q }) => q[2] > 0.03 * k && q[1] > PATH.padFrom * k)), n = line.map((l) => l.n), last = line.length - 1;
  const ends = { low: PATH.low, high: PATH.high }, at = (id) => [ends[id][0] * side * k, ends[id][1] * k, ends[id][2] * k];
  const web = lay(line, shell, skin, size.web[0], k), pad = lay(line, shell, skin, size.pad[0], k), thin = lay(line, shell, skin, size.line[0], k);
  if (!web || !pad || !thin) return false;
  const foot = across(at('low'), web[0][1].p, n[0]), head = across(pad[last][1].p, at('high'), [0, 1, 0]);
  strip(out, [sewn(at('low'), line[0].s, size.web[0], pack), tie(web[0], pack), ...web.slice(1, cut + 2)], [foot, unit(add(foot, n[0])), ...n.slice(1, cut + 2)], size.web, colors.web);
  strip(out, [...pad.slice(cut, last), tie(pad[last], pack), sewn(at('high'), line[last].s, size.pad[0], pack)], [...n.slice(cut, last), unit(add(head, n[last])), head], size.pad, colors.pad);
  strip(out, thin.slice(cut), n.slice(cut), size.line, colors.web);
  const { d, s } = line[cut], [wide, , lift] = size.buckle, mid = pad[cut][1];
  const block = [-1, 1].map((e) => [-1, 0, 1].map((j) => ({ p: add(add(mid.p, d, e * wide * 0.4), s, (j * wide) / 2), w: mid.w })));
  strip(out, block, [n[cut], n[cut]], [wide, size.buckle[1], lift + size.web[1]], colors.web);
  return true;
}

/** ผิวที่ใส่อยู่ → สายสองข้าง { pos, idx, w, col } | null · colors = { pad, web } คู่สี [มืด ซีด] เป็น rgb · k = หน่วยเกมต่อเมตร */
export function buildStraps(shell, skin, { k, pack, colors }) {
  const out = mesh();
  return [1, -1].every((side) => oneSide(out, shell, skin, side, k, pack, colors)) ? out : null;
}
