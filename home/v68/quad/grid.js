// grid.js — ตารางช่องบิด (Irregular Quad) : สามเหลี่ยม → จับคู่เป็นสี่เหลี่ยม → แบ่งย่อยเป็น 4 ด้านล้วน → เกลี่ยจุด · ไม่รู้จักภาพ
/** สุ่มทวนซ้ำได้ (mulberry32) */
export function makeRng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ROW = Math.sqrt(3) / 2;
const edgeKey = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
/** บวก = มุมนี้นูนและหันขึ้นฟ้า */
const turn = (a, b, c) => (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);

/** จุดและสามเหลี่ยมในกรอบหกเหลี่ยมรัศมี rings */
function triangles(rings, side) {
  const verts = [], id = new Map(), tris = [];
  const at = (q, r) => id.get(q + '_' + r);
  for (let r = -rings; r <= rings; r++) for (let q = Math.max(-rings, -rings - r); q <= Math.min(rings, rings - r); q++) {
    id.set(q + '_' + r, verts.length);
    verts.push({ x: (q + r / 2) * side, z: r * ROW * side });
  }
  for (const key of id.keys()) {
    const [q, r] = key.split('_').map(Number), a = at(q, r), b = at(q + 1, r), c = at(q, r + 1), d = at(q + 1, r - 1);
    if (b !== undefined && c !== undefined) tris.push([a, b, c]);
    if (b !== undefined && d !== undefined) tris.push([a, b, d]);
  }
  return { verts, tris };
}

/** จุดและสามเหลี่ยมในกรอบจัตุรัส n × n (หน่วย side) กลางอยู่ที่ 0,0 : แถวคี่มีจุดปิดหัวท้าย ขอบจึงตรง */
function squareTriangles(n, side) {
  const rows = Math.round(n / ROW), verts = [], line = [], tris = [], half = n * side / 2;
  for (let r = 0; r <= rows; r++) {
    const xs = r % 2 ? [0, ...Array.from({ length: n }, (_, i) => i + 0.5), n] : Array.from({ length: n + 1 }, (_, i) => i);
    line.push(xs.map((x) => verts.push({ x: x * side - half, z: r / rows * n * side - half }) - 1));
  }
  for (let r = 0; r < rows; r++) {
    const odd = line[r % 2 ? r : r + 1], even = line[r % 2 ? r + 1 : r];
    for (let i = 0; i <= n; i++) { tris.push([odd[i], odd[i + 1], even[i]]); if (i < n) tris.push([even[i], even[i + 1], odd[i + 1]]); }
  }
  return { verts, tris };
}

/** สุ่มจับคู่สามเหลี่ยมที่ติดกันเป็นสี่เหลี่ยม · ที่เหลือคู่ไม่ได้คงเป็นสามเหลี่ยม */
function mergePairs(tris, rng) {
  const owners = new Map(), used = new Set(), faces = [];
  tris.forEach((t, i) => t.forEach((v, k) => { const e = edgeKey(v, t[(k + 1) % 3]); owners.set(e, [...(owners.get(e) ?? []), i]); }));
  const pairs = [...owners].filter(([, o]) => o.length === 2);
  for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  for (const [e, [i, j]] of pairs) {
    if (used.has(i) || used.has(j)) continue;
    used.add(i); used.add(j);
    const [a, b] = e.split('_').map(Number), far = (t) => t.find((v) => v !== a && v !== b);
    faces.push([far(tris[i]), a, far(tris[j]), b]);
  }
  tris.forEach((t, i) => { if (!used.has(i)) faces.push(t); });
  return faces;
}

/** แบ่งทุกหน้าที่จุดกึ่งกลาง → สี่เหลี่ยมล้วน */
function subdivide(verts, faces) {
  const mids = new Map(), cells = [];
  const mid = (a, b) => {
    const k = edgeKey(a, b);
    if (!mids.has(k)) { mids.set(k, verts.length); verts.push({ x: (verts[a].x + verts[b].x) / 2, z: (verts[a].z + verts[b].z) / 2 }); }
    return mids.get(k);
  };
  for (const f of faces) {
    const c = verts.length, n = f.length;
    verts.push({ x: f.reduce((s, v) => s + verts[v].x, 0) / n, z: f.reduce((s, v) => s + verts[v].z, 0) / n });
    f.forEach((v, i) => {
      const q = [v, mid(v, f[(i + 1) % n]), c, mid(f[(i + n - 1) % n], v)];
      cells.push(turn(verts[q[0]], verts[q[1]], verts[q[2]]) > 0 ? q : q.reverse());
    });
  }
  return cells;
}

/** มุมแคบสุดของช่อง (ไซน์) · ≤ 0 = ช่องพลิกหรือบุบ */
export function squareness(verts, q) {
  let worst = 1;
  for (let i = 0; i < 4; i++) {
    const a = verts[q[(i + 3) % 4]], b = verts[q[i]], c = verts[q[(i + 1) % 4]];
    worst = Math.min(worst, turn(a, b, c) / (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) || 1));
  }
  return worst;
}

/** แรงดึงของช่องเข้าหาสี่เหลี่ยมจัตุรัสที่พอดีที่สุด (ขนาดด้าน = side) */
function pullSquare(verts, q, half, force) {
  let cx = 0, cz = 0, ax = 0, az = 0;
  for (const v of q) { cx += verts[v].x / 4; cz += verts[v].z / 4; }
  const spin = (x, z, k) => (k === 0 ? [x, z] : k === 1 ? [z, -x] : k === 2 ? [-x, -z] : [-z, x]);
  q.forEach((v, k) => { const [x, z] = spin(verts[v].x - cx, verts[v].z - cz, (4 - k) % 4); ax += x; az += z; });
  const len = Math.hypot(ax, az) || 1, r = half * Math.SQRT2;
  q.forEach((v, k) => { const [x, z] = spin((ax / len) * r, (az / len) * r, k); force[v].x += cx + x - verts[v].x; force[v].z += cz + z - verts[v].z; force[v].n += 1; });
}

/** เลื่อนจุดเท่าที่ทุกช่องรอบจุดยังนูน */
function nudge(grid, v, dx, dz) {
  const p = grid.verts[v], x = p.x, z = p.z, R = grid.edge;
  if (R) { if (Math.abs(Math.abs(x) - R) < 1e-6) dx = 0; if (Math.abs(Math.abs(z) - R) < 1e-6) dz = 0; }   // จุดบนขอบจัตุรัสเลื่อนได้แค่ตามขอบ
  for (let k = 1; k > 0.2; k /= 2) {
    p.x = x + dx * k; p.z = z + dz * k;
    if (grid.around[v].every((c) => squareness(grid.verts, grid.cells[c]) > 0.34)) return;
  }
  p.x = x; p.z = z;
}

/** เกลี่ยให้ทุกช่องใกล้จัตุรัส */
export function relax(grid, rounds, rate) {
  for (let i = 0; i < rounds; i++) {
    const force = grid.verts.map(() => ({ x: 0, z: 0, n: 0 }));
    for (const q of grid.cells) pullSquare(grid.verts, q, grid.half, force);
    force.forEach((f, v) => nudge(grid, v, (f.x / f.n) * rate, (f.z / f.n) * rate));
  }
}

/** ทำแนวรอยต่อ (ตลิ่ง หน้าผา) ให้โค้งลื่น : จุดบนแนวเลื่อนเข้าหากลางเพื่อนบนแนวเดียวกัน แล้วช่องข้าง ๆ ปรับตาม */
export function smoothContours(grid, classOf, rounds = 24) {
  const chain = grid.verts.map(() => []);
  for (const e of grid.edges) if (e.cells[1] === undefined || classOf(e.cells[0]) !== classOf(e.cells[1])) { chain[e.a].push(e.b); chain[e.b].push(e.a); }
  for (let i = 0; i < rounds; i++) {
    chain.forEach((n, v) => {
      if (n.length !== 2) return;
      const p = grid.verts[v], a = grid.verts[n[0]], b = grid.verts[n[1]];
      nudge(grid, v, ((a.x + b.x) / 2 - p.x) * 0.5, ((a.z + b.z) / 2 - p.z) * 0.5);
    });
    relax(grid, 1, 0.12);
  }
}

function link(verts, cells) {
  const around = verts.map(() => []), edges = new Map();
  cells.forEach((q, c) => q.forEach((v, k) => {
    around[v].push(c);
    const w = q[(k + 1) % 4], key = edgeKey(v, w);
    if (!edges.has(key)) edges.set(key, { a: v, b: w, cells: [], sides: [] });
    edges.get(key).cells.push(c); edges.get(key).sides.push(k);
  }));
  const near = cells.map(() => [null, null, null, null]);
  for (const e of edges.values()) if (e.cells.length === 2) {
    near[e.cells[0]][e.sides[0]] = { cell: e.cells[1], side: e.sides[1] };
    near[e.cells[1]][e.sides[1]] = { cell: e.cells[0], side: e.sides[0] };
  }
  return { around, edges: [...edges.values()], near };
}

/** → { verts[{x,z}], cells[[v×4]], edges, near[cell][side] = { cell, side } | null, around[v] = [cell] } */
export function makeGrid(seed, { rings = 9, side = 2, square = 0, rounds = 60 } = {}) {
  const { verts, tris } = square ? squareTriangles(square, side) : triangles(rings, side), cells = subdivide(verts, mergePairs(tris, makeRng(seed)));
  const grid = { verts, cells, edge: square * side / 2, half: side * 0.235, ...link(verts, cells) };
  for (let i = 0; i < 12; i++) grid.around.forEach((cs, v) => {   // Laplacian : เข้าหาค่าเฉลี่ยของช่องรอบจุด
    if (cs.length < 3) return;
    const c = cs.map((k) => centerOf(grid, k));
    nudge(grid, v, (c.reduce((s, p) => s + p.x, 0) / c.length - verts[v].x) * 0.4, (c.reduce((s, p) => s + p.z, 0) / c.length - verts[v].z) * 0.4);
  });
  relax(grid, rounds, 0.35);
  return grid;
}
export function centerOf(grid, c) {
  let x = 0, z = 0;
  for (const v of grid.cells[c]) { x += grid.verts[v].x / 4; z += grid.verts[v].z / 4; }
  return { x, z };
}
