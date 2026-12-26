import { makeRng } from 'quad/grid.js';
import { HUNT, HUNT_DECOR } from './configHunting.js';
import { POOLS } from './configFishing.js';

// จำลองน้ำเฉพาะช่วงของแผนที่เดิม (|z| ≤ core) ที่มีวังตกปลา · ช่วงนอกนั้นผิวน้ำเป็นแถบนิ่งต่อเนื่องใน huntingWaterView.js
const { core: limit, waterY, stream: W } = HUNT;
const cols = 22, cell = 2 * W.water / cols, rows = Math.round(2 * limit / cell);
const maxWave = 0.04, discharge = 0.09;
const size = cols * rows, dt = 1 / 30, maxSteps = 4, gravity = 9.81;
const clamp = (x, top = 1) => Math.max(0, Math.min(top, x));
const offset = c => (c + 0.5) * cell - W.water;
const along = r => (r + 0.5) * cell - limit;
const poolAt = z => Math.max(...POOLS.map(p => Math.exp(-((z - p.z) ** 2) / 2)));

// เดินลำดับสุ่มเดียวกับกลุ่มหินริมตลิ่งใน huntingDecor รวมก้อนที่ไม่ผ่านเงื่อนไขวาง
function obstacles(S) {
  const rng = makeRng(S.seed + 41), rocks = [];
  const stone = () => { rng(); rng(); };
  function rock(x, z, radius, wet = false) {
    if (!wet) stone();
    const near = p => Math.hypot(p.x - x, p.z - z);
    if (S.onBridge(x, z) || S.finds.some(p => near(p) <= 0.8) || S.trees.some(p => near(p) <= p.r + 0.5)) return;
    const top = S.height(x, z) + radius * (0.45 + rng() * 0.4);
    rng(); rng();
    if (top > waterY && S.streamOf({ x, z }) < W.water + radius) rocks.push({ x, z, radius });
  }
  for (let i = 0; i < HUNT_DECOR.bank; i++) {
    const z = (rng() * 2 - 1) * limit, sign = rng() < 0.5 ? -1 : 1;
    const d = W.water - 0.2 + rng() ** 1.6 * 1.1, x = S.streamX(z) + sign * d;
    rock(x, z, 0.1 + rng() * 0.15, d < W.water);
    for (let j = 0; j < 2; j++) rock(x + (rng() - 0.5) * 0.7, z + (rng() - 0.5) * 0.7, 0.04 + rng() * 0.05);
  }
  for (const b of HUNT.bridges) for (const dx of [-0.6, 0.6]) {
    for (const dz of [-b.d / 2, b.d / 2]) rocks.push({ x: b.x + dx, z: b.z + dz, radius: 0.09 });
  }
  return rocks;
}

// พิกัดตามร่องน้ำ ท่อแนวยาวพาแกน x เลี้ยวตามความชันของเส้นกลาง
function grid(S) {
  const depth = new Float64Array(size), pool = new Float32Array(size), slope = new Float32Array(rows);
  const solid = new Uint8Array(size), blocks = obstacles(S);
  for (let r = 0; r < rows; r++) {
    const z = along(r), axis = S.streamX(z), calm = poolAt(z);
    slope[r] = (S.streamX(z + cell / 2) - S.streamX(z - cell / 2)) / cell;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = axis + offset(c);
      solid[i] = blocks.some(b => (x - b.x) ** 2 + (z - b.z) ** 2 <= b.radius ** 2);
      depth[i] = solid[i] ? 0 : waterY - S.height(x, z);
      pool[i] = calm;
    }
  }
  return { depth, pool, slope, solid, cols, rows, cell, offset, along };
}

// ฟังก์ชันกระแสที่มุมช่อง ผลต่างตามขอบให้ปริมาณไหลผ่านต่อความกว้าง
// ทุกหน้าตัดรับและส่งน้ำเท่ากัน วังน้ำแผ่กระแสออกกว้าง ลดความเร็วกลางร่อง
function streamLines(f) {
  const stride = cols + 1, psi = new Float64Array(stride * (rows + 1));
  for (let r = 0; r <= rows; r++) {
    const start = r * stride, calm = poolAt(along(r - 0.5));
    for (let c = 0; c < cols; c++) {
      const d = Math.abs(offset(c)) / W.water;
      const weight = (1 - d ** 2) ** (5 - 4.3 * calm) * Math.min(1, (1 - d) * 2.5);
      psi[start + c + 1] = psi[start + c] + weight;
    }
    const scale = discharge / (cell * psi[start + cols]);
    for (let c = 1; c <= cols; c++) psi[start + c] *= scale;
  }
  // กำหนดค่าคงที่รอบสิ่งกีดขวาง น้ำจึงเลี้ยวอ้อมโดยไม่มีท่อผ่านเนื้อหิน
  const walls = [];
  for (let i = 0; i < size; i++) if (f.solid[i]) walls.push(i);
  for (let pass = 0; pass < 100; pass++) for (const i of walls) {
    const j = i + Math.floor(i / cols), k = j + stride;
    const mean = (psi[j] + psi[j + 1] + psi[k] + psi[k + 1]) / 4;
    const value = i % cols === 0 ? 0 : i % cols === cols - 1 ? discharge / cell : mean;
    psi[j] = psi[j + 1] = psi[k] = psi[k + 1] = value;
  }
  return psi;
}

function pipes(f) {
  const psi = streamLines(f), stride = cols + 1;
  const baseX = new Float64Array(size), baseZ = new Float64Array(size);
  const kx = new Float64Array(size), kz = new Float64Array(size), { depth } = f;
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(i / cols), k = j + stride;
    baseX[i] = psi[j + 1] - psi[k + 1];
    baseZ[i] = psi[k + 1] - psi[k];
    if (i % cols < cols - 1) kx[i] = gravity * dt / cell * Math.min(depth[i], depth[i + 1]);
    if (i + cols < size) kz[i] = gravity * dt / cell * Math.min(depth[i], depth[i + cols]);
  }
  return { baseX, baseZ, kx, kz };
}

// ท่อเสมือนเชิงเส้นรอบการไหลคงตัว แยกส่วนคลื่นออกเพื่อไม่ให้ระดับน้ำสะสมความคลาดเคลื่อน
function waves(f) {
  const { kx, kz, baseX, baseZ } = pipes(f);
  const eta = new Float64Array(size + cols), qx = new Float64Array(size), qz = new Float64Array(size);
  const u = new Float32Array(size), v = new Float32Array(size), { depth, slope } = f;
  Object.assign(f, { u, v, eta: eta.subarray(0, size), baseX, baseZ });
  function advance() {
    for (let i = 0; i < size; i++) {
      qx[i] = 0.92 * qx[i] + kx[i] * (eta[i] - eta[i + 1]);
      qz[i] = 0.92 * qz[i] + kz[i] * (eta[i] - eta[i + cols]);
    }
    let scaleDown = 1;
    for (let i = 0; i < size; i++) {
      const left = i ? qx[i - 1] : 0, north = i >= cols ? qz[i - cols] : 0;
      eta[i] += dt / cell * (left - qx[i] + north - qz[i]);
      const bound = Math.min(maxWave, depth[i] * 0.85);
      if (Math.abs(eta[i]) > bound) scaleDown = Math.min(scaleDown, bound / Math.abs(eta[i]));
    }
    if (scaleDown < 1) attenuate(scaleDown);
    for (let i = 0; i < size; i++) {
      if (!depth[i]) continue;
      const west = i ? baseX[i - 1] + qx[i - 1] : 0;
      const north = i >= cols ? baseZ[i - cols] + qz[i - cols] : baseZ[i];
      const scale = 0.5 / (depth[i] + eta[i]);
      v[i] = (baseZ[i] + qz[i] + north) * scale;
      u[i] = (baseX[i] + qx[i] + west) * scale + slope[Math.floor(i / cols)] * v[i];
    }
  }
  function attenuate(k) {
    for (let i = 0; i < size; i++) { eta[i] *= k; qx[i] *= k; qz[i] *= k; }
  }
  return advance;
}

function sample(S, f, x, z) {
  const dx = x - S.streamX(z);
  if (Math.abs(dx) >= W.water) return { u: 0, v: 0, depth: 0, h: waterY };
  const a = clamp((dx + W.water) / cell - 0.5, cols - 1);
  const b = clamp((z + limit) / cell - 0.5, rows - 1);
  const c = Math.min(cols - 2, Math.floor(a)), r = Math.min(rows - 2, Math.floor(b));
  const i = r * cols + c, j = i + cols, s = a - c, t = b - r;
  const read = arr => (1 - t) * ((1 - s) * arr[i] + s * arr[i + 1]) + t * ((1 - s) * arr[j] + s * arr[j + 1]);
  if (f.solid[Math.round(b) * cols + Math.round(a)]) return { u: 0, v: 0, depth: 0, h: waterY };
  const h = waterY + read(f.eta);
  return { u: read(f.u), v: read(f.v), depth: Math.max(0, h - S.height(x, z)), h };
}

// ย้ายน้ำจากวงรอบเข้าหาศูนย์กลาง ปรับแรงทั้งวงพร้อมกันเพื่อรักษามวล
function disturb(S, f, x, z, power) {
  if (Math.abs(z) > limit || S.streamOf({ x, z }) >= W.water || !Number.isFinite(power)) return;
  const row = Math.floor((z + limit) / cell), points = [];
  let total = 0, weight = 0;
  for (let r = Math.max(0, row - 5); r <= Math.min(rows - 1, row + 5); r++) {
    const dz = (along(r) - z) / cell, axis = S.streamX(along(r));
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c, d2 = ((axis + offset(c) - x) / cell) ** 2 + dz ** 2;
      if (d2 > 25 || !f.depth[i]) continue;
      const inner = Math.exp(-d2 / 2), outer = Math.exp(-d2 / 7);
      points.push({ i, inner, outer });
      total += inner; weight += outer;
    }
  }
  let amplitude = 0.055 * clamp(power);
  for (const p of points) {
    p.change = p.inner - p.outer * total / weight;
    if (!p.change) continue;
    const room = Math.min(maxWave, f.depth[p.i] * 0.85) - Math.sign(p.change) * f.eta[p.i];
    amplitude = Math.min(amplitude, room / Math.abs(p.change));
  }
  for (const p of points) f.eta[p.i] += amplitude * p.change;
}
export function createStreamSim(S) {
  const field = grid(S), advance = waves(field);
  let acc = 0;
  advance();
  function step(seconds) {
    acc = Math.min(dt * maxSteps, acc + Math.max(0, seconds));
    while (acc >= dt) { advance(); acc -= dt; }
  }
  return { field, step, at: (x, z) => sample(S, field, x, z), splash: (x, z, power = 1) => disturb(S, field, x, z, power) };
}
