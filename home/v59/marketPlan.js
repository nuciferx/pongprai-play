// ผังตลาดและเนินไร่ Ravenmouth (แผนที่ B) · พิกัดเมืองจาก design/town/round5_coords.md (หน่วยเกมอยู่แล้ว) · ขอบเขตเมือง x 32–61, z 4–39
// ตอนนี้เป็นโครงเปล่า : อาคารเป็นกล่องสีเทา (MODEL) ชนได้ · เมื่อมีโมเดล art.bl_market[<คีย์>] จะวางโมเดลแทนกล่องเอง (ดู marketModels.js)
// พิกัดแผนที่ = พิกัดเมือง − ORIGIN · +x ตะวันออก (เข้าเมือง) · +z ใต้ · โมเดลหันหน้า +z ฐาน y=0 วางด้วย scale 1
import { fromRoad, repel } from './townGround.js';
import { MARKET_DECOR, MARKET_DECOR_BOX, MARKET_RIVER, MARKET_WALL_MORE } from './configMarketYard.js';
import { marketField, marketTrees, riverDip } from './marketGreen.js';
import { BOARD, COUNTER, MARKET_FINDS, MARKET_LOOKS, MARKET_NPCS, WELL } from './configTown.js';

const ORIGIN = Object.freeze({ x: 32, z: 25 });
export const at = (X, Z) => ({ x: X - ORIGIN.x, z: Z - ORIGIN.z });
const HALF = Math.PI / 2;

export const MARKET = Object.freeze({
  id: 'market', bounds: Object.freeze({ x0: at(32, 0).x, x1: at(61, 0).x, z0: at(0, 4).z, z1: at(0, 39).z }),
  start: Object.freeze({ ...at(33.5, 25), yaw: HALF, cam: -1.35 }),
  view: { fog: [18, 40], shade: 1, haze: '#c4baa4' },
  cam: { pitch: 0.6, dist: 13 },
});

/** ขนาดในพิกัดของโมเดล [กว้าง x, ลึก z, สูง, สีกล่องแทน] */
export const MODEL = Object.freeze({
  market_depot: [8, 6, 1.5, '#8f8f8a'], market_tower: [3, 3, 4.2, '#7f7f7c'], market_belltower: [3.6, 4.5, 3.4, '#858582'],
  market_house: [6, 4, 1.3, '#979792'], market_granary: [5, 4, 1.3, '#8c8c88'], market_apothecary: [4, 4, 1.3, '#999994'],
  market_forge: [6, 4, 1.5, '#767674'], market_weaver: [6, 3, 1.4, '#8e8e8a'], market_oven: [5, 3.6, 1.3, '#82827f'],
  market_terrace: [11, 6, 0.25, '#a3a398'], market_well: [2.4, 2.4, 0.55, '#6f6f6c'], market_board: [2.6, 1, 0.9, '#9a9a94'],
  market_stall: [4, 2.4, 0.9, '#a5a5a0'], market_stall_bread: [3.4, 2.4, 0.9, '#a5a5a0'], market_wall: [1.3, 1.4, 1.9, '#77746d'],
  market_counter: COUNTER.size, market_well_broken: [2.4, 2.4, 1.75, '#6f6f6c'], market_well_fixed: [2.4, 2.4, 1.79, '#7a7a76'],
  market_find_crate: [0.54, 0.52, 0.42, '#a9855a'], market_find_sack: [0.36, 0.36, 0.45, '#b8a77e'], market_find_basket: [0.46, 0.46, 0.48, '#a88f5c'],
});

const prop = (key, X, Z, o = {}) => ({ key, ...at(X, Z), yaw: 0, solid: true, ...o });
/** อาคารสูง : ใช้วัสดุโปร่งเมื่อบังตัวเรา · ร้านเจฟเป็นเปลือกผนังสามด้าน เปิดช่องด้านใต้ (shell) ให้เดินเข้าได้ */
export const BUILDINGS = Object.freeze([
  prop('market_depot', 39, 20, { shell: { gap: 2, t: 0.3 } }), prop('market_tower', 32, 21), prop('market_belltower', 48, 21),
  prop('market_house', 54, 19), prop('market_granary', 53, 10.5), prop('market_apothecary', 58, 12),
  prop('market_forge', 37, 33), prop('market_weaver', 49, 37), prop('market_oven', 58, 31),
]);
export const PROPS = Object.freeze([
  prop('market_terrace', 44, 11.5, { solid: false }), prop('market_well', WELL.X, WELL.Z, { rig: true }), prop('market_board', BOARD.X, BOARD.Z),
  prop('market_counter', COUNTER.X, COUNTER.Z),
  prop('market_stall', 44, 29.5), prop('market_stall', 49, 30), prop('market_stall_bread', 53.6, 29.5),
]);

/** กำแพงซากเหล็กในขอบเขต (เหนือ → ตะวันตก → ใต้) เว้นช่องประตู z 23–27 */
export const WALL = Object.freeze({ piece: 1.2, model: 4, thick: 1.4, lines: [[[61, 7.33], [57, 6], [46, 6], [38, 9], [33, 14], [32, 18], [32, 23]], [[32, 27], [32, 33], [31, 38]]] });
function pieces() {
  const out = [];
  for (const line of WALL.lines) {
    const pts = line.map(([X, Z]) => at(X, Z));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], dx = c.x - a.x, dz = c.z - a.z, n = Math.max(1, Math.round(Math.hypot(dx, dz) / WALL.piece));
      for (let k = 0; k < n; k++) out.push({ key: 'market_wall', x: a.x + dx * (k + 0.5) / n, z: a.z + dz * (k + 0.5) / n, len: Math.hypot(dx, dz) / n + 0.1, yaw: Math.atan2(-dz, dx) });
    }
  }
  return out;
}
export const WALL_PIECES = Object.freeze(pieces());

/** เส้นทาง [จุด..., กว้าง] จาก "เส้นกึ่งกลาง" ใน round5_coords.md */
const line = (width, points) => ({ width, points: points.map(([X, Z]) => at(X, Z)) });
export const ROADS = Object.freeze({
  main: line(3.6, [[30, 25], [62, 25]]),
  alley: line(1.9, [[35, 25], [35, 29], [41, 35], [49, 34], [54, 33], [55, 28], [60, 25]]),
  fields: line(1.7, [[44, 25], [44, 18], [47, 14], [53, 14], [58, 16], [60, 25]]),
  garden: line(1.3, [[32.4, 18], [38, 16], [47, 14]]),
});

/** ชาวเมือง 7 คน (npcTalk.js) : โครงกระดูกจาก npc/<id>.json · ชื่อ คำพูด และพิกัดอยู่ใน configTown.js */
export const NPCS = Object.freeze(MARKET_NPCS.map(({ X, Z, ...n }) => Object.freeze({ ...n, ...at(X, Z), yaw: 0 })));

/** ของค้นได้ครั้งเดียว 9 จุด และจุดแตะอ่าน 5 จุด (ข้อความอยู่ใน configTown.js) */
export const FINDS = Object.freeze(MARKET_FINDS.map(({ X, Z, ...f }, i) => Object.freeze({ r: 0.4, ms: 1100, tool: null, yaw: i * 1.3, ...f, ...at(X, Z) })));
export const LOOKS = Object.freeze(MARKET_LOOKS.map(({ X, Z, ...l }) => Object.freeze({ ...l, ...at(X, Z) })));
/** จุดซ่อมรอกบ่อหิน (MACHINE.market_well) · จุดแตะเปิดแผง : เคาน์เตอร์ร้านเจฟ (แลกของ) และบอร์ดงาน */
const MACHINES = Object.freeze({ market_well: Object.freeze({ ...at(WELL.X, WELL.Z), yaw: 0, r: WELL.r }) });
export const PANELS = Object.freeze([COUNTER, BOARD].map(({ X, Z, r, label, panel }) => Object.freeze({ ...at(X, Z), r, label, panel })));

/** ประตูตะวันตก (ข้ามไปลานหน้าประตู · แผนที่ gate) และจุดเกิดเมื่อมาจากแผนที่นั้น */
export const DOORS = Object.freeze([{ to: 'gate', ...at(32.2, 25), r: 1.2, label: 'ออกประตูเมือง', caption: 'เดินออกประตูตะวันตกกลับลานหน้าเมือง…' }]);
export const ARRIVE = Object.freeze({ gate: MARKET.start });

/** แม่น้ำใต้เมืองและทางที่ระบายพื้นเพิ่ม (ลานกลางรอบบ่อ · ถนนใหญ่ต่อออกนอกเขต) */
export const RIVER = line(MARKET_RIVER.width, MARKET_RIVER.points);
export const FLOORS = Object.freeze([...Object.values(ROADS), line(3.6, [[14, 25], [70, 25]]), line(6.6, [[43, 27], [56, 27.5]]), line(2.6, [[37, 36.6], [37, 38]]), line(3, [[54, 34], [58, 34.6]])]);
export const riverAt = (x, z) => fromRoad(RIVER, x, z);
/** กำแพงทุกแนว (รวมส่วนต่อนอกเขต) ในพิกัดแผนที่ */
export const WALL_LINES = Object.freeze([...WALL.lines, ...MARKET_WALL_MORE].map((l) => l.map(([X, Z]) => at(X, Z))));
const NORTH = [...WALL.lines[0]].reverse().map(([X, Z]) => at(X, Z)), WEST = [...WALL.lines[1], MARKET_WALL_MORE[1][1]].map(([X, Z]) => at(X, Z));
/** ค่า to ที่ from = v บนเส้นหักที่ from เพิ่มตลอด (นอกช่วง = ปลายเส้น) */
function along(points, from, to, v) {
  const i = points.findIndex((q) => q[from] >= v);
  if (i <= 0) return i ? points.at(-1)[to] : points[0][to];
  const a = points[i - 1], b = points[i];
  return b[from] === a[from] ? b[to] : a[to] + (b[to] - a[to]) * (v - a[from]) / (b[from] - a[from]);
}
/** ห่างแนวกำแพง : บวก = นอกเมือง ลบ = ในเมือง */
export function outside(x, z) {
  const far = Math.min(...WALL_LINES.map((points) => fromRoad({ points, width: 0 }, x, z)));
  if (x > MARKET.bounds.x1 + 1.5) return x - MARKET.bounds.x1 - 1.5;   // ตะวันออกพ้นรั้วกั้นเป็นที่รกถึงริมน้ำ
  return z < along(NORTH, 'x', 'z', x) || x < along(WEST, 'z', 'x', z) ? far : -far;
}

/** พื้นราบในเมือง เนินอ่อนนอกขอบทางเหนือกับตะวันตก ตลิ่งลาดลงแม่น้ำทางใต้ */
export function height(x, z) {
  const { x0, z0 } = MARKET.bounds, out = Math.min(6, Math.max(0, x0 - 1 - x, z0 - z));
  return out * out * 0.035 * (1 + 0.25 * Math.sin(x * 0.5 + z * 0.3)) * Math.min(1, Math.max(0, riverAt(x, z) / 4)) + riverDip(riverAt(x, z));
}

/** กล่องกันชนในแกนโลก */
export function box(o) {
  const [w, d] = MODEL[o.key], c = Math.abs(Math.cos(o.yaw)), s = Math.abs(Math.sin(o.yaw));
  return { x: o.x, z: o.z, w: w * c + d * s, d: w * s + d * c };
}
/** เปลือกผนังของอาคาร shell : เหนือ ตะวันตก ตะวันออก และด้านใต้สองท่อนเว้นช่อง gap */
export function shellBoxes(o) {
  const { x, z, w, d } = box(o), { gap, t } = o.shell, side = (w - gap) / 2;
  return [
    { x, z: z - (d - t) / 2, w, d: t }, { x: x - (w - t) / 2, z, w: t, d }, { x: x + (w - t) / 2, z, w: t, d },
    { x: x - (gap + side) / 2, z: z + (d - t) / 2, w: side, d: t }, { x: x + (gap + side) / 2, z: z + (d - t) / 2, w: side, d: t },
  ];
}
export const footprint = (o) => (o.shell ? shellBoxes(o) : [box(o)]);
/** กล่องชนของของประดับ (configMarketYard.js) */
const DECOR = MARKET_DECOR.map(([node, x, z, , yaw, size]) => { const [w, d] = MARKET_DECOR_BOX[node], c = Math.abs(Math.cos(yaw)) * size, t = Math.abs(Math.sin(yaw)) * size; return { x, z, w: w * c + d * t, d: w * t + d * c }; });
export const solids = () => [...BUILDINGS, ...PROPS].filter(o => o.solid).flatMap(footprint);

export function make() {
  const { x0, x1, z0, z1 } = MARKET.bounds;
  const roads = FLOORS, trees = marketTrees({ outside, river: riverAt, roads });
  const walls = [...solids(), ...DECOR, ...trees.map((t) => ({ x: t.x, z: t.z, w: 0.34, d: 0.34 })), ...WALL_PIECES.map(({ x, z }) => ({ x, z, w: WALL.thick, d: WALL.thick }))];
  const blocks = r => p => {
    for (const b of walls) repel(p, b, r);
    p.x = Math.max(x0 + r, Math.min(x1 - r, p.x));
    p.z = Math.max(z0 + r, Math.min(z1 - r, p.z));
  };
  const spots = [...NPCS, ...LOOKS], boxes = [...[...BUILDINGS, ...PROPS].map(box), ...DECOR];
  const field = marketField({ roads, boxes, spots, trees, height, outside, river: riverAt });
  return { id: MARKET.id, trees, field, start: MARKET.start, doors: DOORS, arrive: ARRIVE, npcs: NPCS, machines: MACHINES, panels: PANELS, finds: FINDS, looks: LOOKS, height, blocks };
}
