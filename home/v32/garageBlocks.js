// garageBlocks.js — การชนของแผนที่ปั๊มน้ำมันเก่า : ผนังอาคารเป็นกรอบบาง ๆ ของชิ้นอื่นเป็นวงกลม · รับค่าผังจาก garagePlan.js (หน่วยเกม)
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rect = (cx, cz, w, d) => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });

/** อู่ : ผนังหลัง ข้าง หน้า (เปิดเฉพาะช่องซ้าย) เสาลิฟต์ รถบนลิฟต์ โต๊ะช่างกับตู้เครื่องมือ */
function garageWalls(P) {
  const { GARAGE: G, LIFT: L, M } = P, x0 = G.x - G.w / 2, x1 = G.x + G.w / 2, z0 = G.z - G.d / 2, z1 = G.z + G.d / 2, t = G.wall;
  const open0 = G.x + G.bays[0] - G.bayW / 2, open1 = G.x + G.bays[0] + G.bayW / 2, bench = G.x + G.bays[1];
  return [
    { x0, x1, z0, z1: z0 + t }, { x0, x1: x0 + t, z0, z1 }, { x0: x1 - t, x1, z0, z1 },
    { x0, x1: open0, z0: z1 - t, z1 }, { x0: open1, x1, z0: z1 - t * 2, z1 },
    rect(L.x, L.z, L.w, L.len),
    ...[-1, 1].map((s) => rect(L.x + s * (L.w / 2 + 0.35 * M), L.z, 0.36 * M, 0.5 * M)),
    { x0: bench - 1.95 * M, x1: bench + 1.15 * M, z0: z0 + t, z1: z0 + t + 0.85 * M },
  ];
}
/** ร้าน : ผนังหลังรวมชั้นวาง ข้าง หน้าซ้ายใต้หน้าต่าง หน้าขวา เคาน์เตอร์ ตู้เย็น */
function shopWalls(P) {
  const { SHOP: S, M } = P, x0 = S.x - S.w / 2, x1 = S.x + S.w / 2, z0 = S.z - S.d / 2, z1 = S.z + S.d / 2, u = S.wall;
  return [
    { x0, x1, z0, z1: z0 + u + S.shelfD }, { x0, x1: x0 + u, z0, z1 }, { x0: x1 - u, x1, z0, z1 },
    { x0, x1: S.x + S.door[0], z0: z1 - u, z1 }, { x0: S.x + S.door[1], x1, z0: z1 - u, z1 },
    rect(x0 + 1.0 * M, S.z + 1.0 * M, 1.4 * M, 0.6 * M), rect(x1 - u - 0.4 * M, S.z - 0.6 * M, 0.7 * M, 0.7 * M),
  ];
}
function boxes(P) {
  const { ISLANDS, ISLAND: I, GEN, RACK, M } = P;
  return [
    ...garageWalls(P), ...shopWalls(P),
    ...ISLANDS.map((c) => rect(c.x, c.z, I.w, I.d)),
    rect(GEN.x, GEN.z, GEN.w, GEN.d), rect(RACK.x, RACK.z, 1.2 * M, 0.5 * M),
  ];
}
/** วงชนกลม : เสา ต้นไม้ ซากรถ กองยาง ถัง ป้าย เสาไฟ แบริเออร์ */
function circles(P) {
  const { CANOPY: K, TREES, WRECKS, TIRES, DRUMS, DRUM_DOWN, SIGN, LIGHT, AIR, BARRIERS, onCar, M } = P;
  const car = (c) => [-1, 0, 1].map((k) => ({ ...onCar(c, 0, k * (c.len / 2 - c.w / 2)), r: c.w / 2 }));
  const wall = (b) => [-1, 1].map((k) => ({ x: b.x + Math.cos(b.yaw) * k * 0.6 * M, z: b.z - Math.sin(b.yaw) * k * 0.6 * M, r: 0.36 * M }));
  return [
    ...K.posts.map(([x, z]) => ({ x: K.x + x, z: K.z + z, r: 0.22 * M })), ...TREES.map(([x, z, s]) => ({ x, z, r: 0.22 * s })),
    ...WRECKS.flatMap(car), { x: TIRES.x, z: TIRES.z, r: TIRES.r }, { x: DRUMS.x + 0.3 * M, z: DRUMS.z + 0.25 * M, r: 0.75 * M }, { x: DRUM_DOWN.x, z: DRUM_DOWN.z, r: 0.45 * M },
    { x: SIGN.x - 0.9 * M, z: SIGN.z, r: 0.32 * M }, { x: SIGN.x + 0.9 * M, z: SIGN.z, r: 0.32 * M }, { x: LIGHT.x, z: LIGHT.z, r: 0.25 * M }, { x: AIR.x, z: AIR.z, r: 0.25 * M },
    ...BARRIERS.flatMap(wall),
  ];
}
function pushBox(p, b, radius) {
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, dx = p.x - cx, dz = p.z - cz;
  const ox = (b.x1 - b.x0) / 2 + radius - Math.abs(dx), oz = (b.z1 - b.z0) / 2 + radius - Math.abs(dz);
  if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
}
/** การชน → collide(p) ตามข้อตกลง S.blocks(radius) ของ siteMain.js */
export function garageBlocks(radius, P) {
  const list = boxes(P), round = circles(P), L = P.LOT;
  return (p) => {
    for (const b of list) pushBox(p, b, radius);
    for (const c of round) {
      const d = dist(p, c) || 1e-6, r = c.r + radius;
      if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; }
    }
    p.x = Math.min(L.east - 1, Math.max(L.west + 0.4, p.x)); p.z = Math.min(L.south - 1.1, Math.max(L.north + 1.1, p.z));
  };
}
