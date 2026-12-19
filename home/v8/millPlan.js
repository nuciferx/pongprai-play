// ผังหุบโรงสี · กระแสน้ำไหลไปทาง +z · หน่วยเกม = เมตร × 0.46 (คน 0.805 · ระยะเอื้อม 1.25)
// อาคารและของประกอบเป็นโมเดล Blender ชุด bl_mill (tools/art/blender/mill_*.py) วางด้วย scale 1 · w/d = ขนาดกันชน
export const MILL = {
  id: 'mill', edge: 18, water: -0.19, bank: 1.7, bridge: 2, half: 0.7, span: 2.3,
  start: { x: -10.5, z: 2, yaw: Math.PI / 2, cam: -1.31 },
  exit: { x: -13, z: 2, r: 1 },
  machine: { x: 2.25, z: -0.7, yaw: 0, r: 0.6, scale: 1 },
  hall: { key: 'mill_hall', x: 4.17, z: -2.91, yaw: 0, w: 4.14, d: 3.22 },
  houses: [
    { key: 'mill_house_a', x: -5.6, z: -1, yaw: 0, w: 2.76, d: 2.3 },
    { key: 'mill_house_b', x: -4.6, z: 5.3, yaw: Math.PI, w: 2.76, d: 2.3 },
  ],
  view: { fog: [14, 34], shade: 0.96, haze: '#a4c7c2' },
};
/** ของประกอบฉาก : key = โมเดลใน art.bl_mill · w/d > 0 = กันชน (กล่องตามแกนโลก) */
export const PROPS = [
  { key: 'mill_sign', x: -12.4, z: 0.8, yaw: 0.3 }, { key: 'mill_sign', x: -3, z: 0.75, yaw: -0.2 },
  { key: 'mill_jetty', x: -1.95, z: -3.4, yaw: 0 },
  { key: 'mill_crate', x: 6, z: -1.05, yaw: 0.2, w: 0.42, d: 0.42 }, { key: 'mill_crate', x: 6.45, z: -0.85, yaw: -0.4, w: 0.42, d: 0.42 },
  { key: 'mill_barrel', x: 6.3, z: -0.35, yaw: 0, w: 0.3, d: 0.3 }, { key: 'mill_sacks', x: 3.55, z: -1, yaw: 0.5, w: 0.5, d: 0.4 },
  { key: 'mill_cart', x: 7.1, z: -2.6, yaw: 1.3, w: 1, d: 1.5 },
  { key: 'mill_logs', x: -3.75, z: -1.2, yaw: Math.PI / 2, w: 0.65, d: 1 }, { key: 'mill_crate', x: -7.25, z: -0.05, yaw: 0.6, w: 0.42, d: 0.42 },
  { key: 'mill_garden', x: -8.4, z: 5.4, yaw: Math.PI / 2, w: 0.65, d: 1.15 },
  { key: 'mill_fence', x: -8.4, z: 4.1, yaw: 0, w: 1.5, d: 0.12 }, { key: 'mill_fence', x: -9.2, z: 5.4, yaw: Math.PI / 2, w: 0.12, d: 1.5 },
  { key: 'mill_barrel', x: -3.2, z: 4.3, yaw: 0, w: 0.3, d: 0.3 },
];
const { edge, bank, span, bridge, half, hall, houses, machine } = MILL;
const resin = { item: 'resin', n: 2, label: 'กรีดยางสน', anim: 'chop', tool: null, ms: 1600, look: 'mill_find_resin' };
const wood = { item: 'wood', n: 2, label: 'เก็บไม้', look: 'mill_find_wood' };
const fiber = { item: 'fiber', n: 3, label: 'เก็บกก', anim: 'pick' };
const finds = [
  { item: 'gear', n: 1, x: 4.77, z: -1.55, label: 'ค้นในโรงสี', say: 'เจอเฟืองที่หลุดจากเพลา ยังใช้ได้อยู่', look: 'mill_find_gear' },
  { ...resin, x: -3.5, z: -3.1 }, { ...resin, x: 6.9, z: 1.5 },
  { item: 'scrap', n: 1, x: -7.75, z: 0.75, label: 'เก็บเหล็กเก่า', look: 'mill_find_scrap', yaw: 0.4 },
  { ...wood, x: -6.75, z: 3.55, yaw: 0.2 }, { ...wood, x: 1.9, z: 6, yaw: 1.2, label: 'เก็บไม้ลอยน้ำ' },
  { ...fiber, x: -1.64, z: -1.3 }, { ...fiber, x: 1.64, z: 4 },
].map(f => ({ anim: 'gather', r: 0.4, tool: null, ms: 1100, yaw: 0, ...f }));

export const bend = z => Math.sin(z * 0.42) * Math.min(1, Math.max(0, Math.abs(z) - 7) / 5);
export function height(x, z) {
  const d = Math.abs(x - bend(z));
  const hill = Math.min(8, Math.max(0, Math.max(Math.min(d, edge), Math.abs(z)) - 11));
  const valley = Math.min(1, Math.max(0, (d - 2) / 2));
  return -0.58 * Math.min(1, Math.max(0, (bank - d) / 0.65))
    + valley * hill * hill * 0.022 * (1 + 0.22 * Math.sin(z + x * 0.4));
}
export const deck = x => 0.16 * Math.max(0, 1 - (x / span) ** 2);
function footY(x, z) {
  return Math.abs(z - bridge) <= half && Math.abs(x) <= span ? deck(x) : height(x, z);
}

/** กล่องกันชนของอาคาร เครื่อง และของประกอบ (หน่วยเกม) */
export function solids() {
  const shed = { x: houses[1].x - 1.75, z: houses[1].z, w: 0.75, d: 1.7 };
  return [...houses, shed, hall, { x: machine.x + 0.1, z: machine.z + 0.2, w: 1.2, d: 1.5 }, ...PROPS.filter(p => p.w)];
}
function clear(x, z, list) {
  if (Math.abs(x) < 3 || (x < -9 && Math.abs(z - bridge) < 3.6)) return false;
  return !list.some(b => Math.abs(x - b.x) < b.w / 2 + 1.3 && Math.abs(z - b.z) < b.d / 2 + 1.3);
}
function pines() {
  const trees = finds.filter(f => f.item === 'resin').map(({ x, z }) => ({ x, z, size: 4.6 })), list = solids();
  for (let i = 0; i < 320; i++) {
    const x = 22 * Math.sin(i * 57), z = 22 * Math.sin(i * 73.1);
    if (Math.max(Math.abs(x), Math.abs(z)) < 9.5 || !clear(x, z, list)) continue;
    if (trees.some(t => Math.hypot(x - t.x, z - t.z) < 1.65)) continue;
    trees.push({ x, z, size: 3.4 + 2.1 * Math.abs(Math.sin(i)) });
  }
  return trees;
}
function repel(p, b, r) {
  const dx = p.x - b.x, dz = p.z - b.z;
  const a = b.w / 2 + r - Math.abs(dx), c = b.d / 2 + r - Math.abs(dz);
  if (a <= 0 || c <= 0) return;
  if (a < c) p.x += Math.sign(dx || 1) * a;
  else p.z += Math.sign(dz || 1) * c;
}

export function make() {
  const trees = pines();
  const walls = [...solids(), ...trees.map(t => ({ ...t, w: 0.36, d: 0.36 }))];
  const blocks = r => (p, from) => {
    for (const b of walls) repel(p, b, r);
    p.x = Math.max(r - edge, Math.min(edge - r, p.x));
    p.z = Math.max(r - edge, Math.min(edge - r, p.z));
    const shore = bank + r, lane = half - r;
    if (Math.abs(p.x - bend(p.z)) >= shore || Math.abs(p.z - bridge) <= lane) return;
    if (Math.abs(from.x - bend(from.z)) < shore && Math.abs(from.z - bridge) <= lane) {
      p.z = bridge + Math.sign(p.z - bridge) * lane;
    } else p.x = bend(p.z) + Math.sign(from.x - bend(from.z)) * shore;
  };
  return { id: MILL.id, start: MILL.start, exit: MILL.exit, machines: { mill: machine }, height, footY, finds, trees, blocks };
}
