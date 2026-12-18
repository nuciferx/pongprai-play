// water.js — น้ำแบบท่อเสมือน (virtual pipe) บนตาราง 84×84 ช่องละ 0.5 ม. · ก้าวละ 1/60 วิ ไม่สุ่ม · ไม่รู้จักภาพและ DOM
const G = 9.81, FRICTION = 0.1, DAMP = 0.9993, MIN = 0.003, VMAX = 5;
export const GRID = Object.freeze({ n: 84, cell: 0.5, half: 21, dt: 1 / 60, most: 4 });

/**
 * opt = { ground(x,z), wall(x,z,cell)→bool, level, inflow(x,z)→bool, outflow(x,z)→bool }
 * → { b, h, ux, uz, inQ, sill, step(), run(sec), depth(x,z), surface(x,z), vel(x,z), mean(cells), cellsWhere(fn), save(), load(s) }
 */
export function createWater({ ground, wall, level, inflow, outflow }) {
  const { n: N, cell: D, half: H } = GRID, A = D * D, size = N * N;
  const b = new Float32Array(size), h = new Float32Array(size), qx = new Float32Array(size), qz = new Float32Array(size);
  const k = new Float32Array(size), ux = new Float32Array(size), uz = new Float32Array(size), solid = new Uint8Array(size);
  const xOf = (i) => -H + ((i % N) + 0.5) * D, zOf = (i) => -H + (Math.floor(i / N) + 0.5) * D;
  const src = [], sink = [];
  for (let i = 0; i < size; i++) {
    const x = xOf(i), z = zOf(i);
    b[i] = ground(x, z); solid[i] = wall(x, z, D) ? 1 : 0;
    h[i] = solid[i] ? 0 : Math.max(0, level - b[i]);
    if (!solid[i] && b[i] < level && inflow(x, z)) src.push(i);
    if (!solid[i] && b[i] < level && outflow(x, z)) sink.push(i);
  }
  const w = { N, b, h, ux, uz, solid, xOf, zOf, inQ: 0, sill: level, drain: 6, acc: 0 };

  /** แรงดันจากผิวน้ำที่ต่างกัน → น้ำไหลผ่านท่อระหว่างช่อง i → j (ใช้ความลึกฝั่งต้นทาง) */
  const pipe = (i, j, q, dt) => {
    if (solid[i] || solid[j]) return 0;
    const ei = b[i] + h[i], ej = b[j] + h[j], hu = ei >= ej ? h[i] : h[j];
    if (hu < MIN) return 0;
    const nq = q + dt * G * hu * (ei - ej), u = Math.abs(nq) / (D * hu);
    return nq * DAMP / (1 + dt * FRICTION * u / Math.max(hu, 0.05));
  };
  function pipes(dt) {
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        qx[i] = x < N - 1 ? pipe(i, i + 1, qx[i], dt) : 0;
        qz[i] = z < N - 1 ? pipe(i, i + N, qz[i], dt) : 0;
      }
    }
  }
  /** กันความลึกติดลบ : ช่องที่ส่งน้ำออกเกินที่มี ลดทุกท่อขาออกตามส่วน */
  function limit(dt) {
    for (let i = 0; i < size; i++) {
      const x = i % N, out = Math.max(0, qx[i]) + Math.max(0, qz[i]) + (x > 0 ? Math.max(0, -qx[i - 1]) : 0) + (i >= N ? Math.max(0, -qz[i - N]) : 0);
      k[i] = out * dt > h[i] * A ? (h[i] * A) / (out * dt) : 1;
    }
    for (let i = 0; i < size; i++) {
      qx[i] *= qx[i] > 0 ? k[i] : k[i + 1] ?? 1;
      qz[i] *= qz[i] > 0 ? k[i] : k[i + N] ?? 1;
    }
  }
  function move(dt) {
    for (let i = 0; i < size; i++) {
      const x = i % N, left = x > 0 ? qx[i - 1] : 0, back = i >= N ? qz[i - N] : 0;
      h[i] = Math.max(0, h[i] + (dt * (left - qx[i] + back - qz[i])) / A);
      const d = Math.max(h[i], 0.05), on = h[i] > 0.02;
      ux[i] = on ? clamp((qx[i] + left) / (2 * D * d)) : 0;
      uz[i] = on ? clamp((qz[i] + back) / (2 * D * d)) : 0;
    }
  }
  /** ต้นน้ำเติม inQ ลบ.ม./วิ · ปลายน้ำล้นสันฝาย sill */
  function ends(dt) {
    const add = (dt * w.inQ) / (A * Math.max(1, src.length));
    for (const i of src) h[i] += add;
    for (const i of sink) { const over = b[i] + h[i] - w.sill; if (over > 0) h[i] -= Math.min(h[i], over * w.drain * dt); }
  }
  w.step = (dt = GRID.dt) => { pipes(dt); limit(dt); move(dt); ends(dt); };
  /** เดินตามเวลาจริงด้วยก้าวคงที่ (ไม่เกิน most ก้าวต่อเฟรม) */
  w.run = (sec) => {
    w.acc = Math.min(w.acc + sec, GRID.dt * GRID.most);
    while (w.acc >= GRID.dt) { w.step(); w.acc -= GRID.dt; }
  };
  const at = (x, z) => {
    const cx = Math.floor((x + H) / D), cz = Math.floor((z + H) / D);
    return Math.min(N - 1, Math.max(0, cz)) * N + Math.min(N - 1, Math.max(0, cx));
  };
  w.index = at;
  w.depth = (x, z) => h[at(x, z)];
  w.surface = (x, z) => { const i = at(x, z); return b[i] + h[i]; };
  w.vel = (x, z) => { const i = at(x, z); return [ux[i], uz[i]]; };
  w.mean = (cells) => cells.reduce((s, i) => s + b[i] + h[i], 0) / Math.max(1, cells.length);
  w.cellsWhere = (fn) => { const out = []; for (let i = 0; i < size; i++) if (!solid[i] && fn(xOf(i), zOf(i), b[i], h[i])) out.push(i); return out; };
  w.save = () => ({ h: h.slice(), qx: qx.slice(), qz: qz.slice(), inQ: w.inQ, sill: w.sill });
  w.load = (s) => { h.set(s.h); qx.set(s.qx); qz.set(s.qz); w.inQ = s.inQ; w.sill = s.sill; w.acc = 0; };
  return w;
}
const clamp = (v) => Math.max(-VMAX, Math.min(VMAX, v));
