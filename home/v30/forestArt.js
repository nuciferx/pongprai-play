// ป่าผืนแรก ใช้ผังเดียวกับพื้นชน
import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { Bucket, inQuad, lerp3, mix, noise, rgb, tint, up } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { SPOT, WOODS } from './config.js';
import { height } from './forestPlan.js';

const bark = rgb('#55392e'), wood = rgb('#916444'), cut = rgb('#ebbd79'), moss = rgb('#668536');
const rust = rgb('#b35532'), iron = rgb('#414648'), zinc = rgb('#759390'), cream = rgb('#fff1b9');
const S = SPOT.station, sides = [-1, 1], tau = Math.PI * 2;
const pt = (x, y, z) => ({ x, y, z });
const add = (p, x, y, z) => pt(p.x + x, p.y + y, p.z + z);
const radial = (p, a, r, h = 0) => add(p, r * Math.cos(a), h, r * Math.sin(a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yard = p => Math.max(Math.abs(p.x - S.x) - S.w / 2, Math.abs(p.z - S.z) - S.d / 2);
const place = (m, p) => {
  const b = new Bucket();
  b.model({ parts: { m } }, p, 1);
  return b;
};

function floorColor(F, p) {
  const { x, y, z } = p, n = soft(x, z, 7), edge = (n - 0.5) * 0.44;
  const patch = spot => ramp(spot.r + 0.9, spot.r - 1, dist(p, spot) + edge);
  let c = mix(rgb('#385533'), rgb('#838042'), soft(x * 0.42, z * 0.42, 17));
  c = mix(c, rgb('#815635'), 0.35 * ramp(0.45, 1, n));   // ดินโผล่น้อยลง ให้หญ้ากลืนกับพื้น
  c = mix(c, rgb('#365037'), patch(SPOT.grove));
  c = mix(c, rgb('#95b953'), patch(SPOT.meadow));
  c = mix(c, rgb('#99784e'), ramp(1.6, 0.25, yard(p) + edge));
  c = mix(c, rgb('#c09961'), ramp(1.05, 0.52, F.trailOf(p) + edge));
  const bank = mix(rgb('#d1b47e'), rgb('#474d3c'), ramp(-0.12, -0.85, y));
  return tint(mix(c, bank, ramp(2.25, 1.48, F.streamOf(p) + edge)), 0.82 + n * 0.32);
}

// ผิวน้ำใช้สามเหลี่ยมเดียวกับตลิ่ง ปิดรอยต่อที่โค้งน้ำ
function terrain(F, wet) {
  const b = new Bucket();
  const sample = p => {
    const y = F.height(p.x, p.z), v = pt(p.x, wet ? 0 : y, p.z);
    const c = wet ? mix(rgb('#227e89'), rgb('#89d6be'), ramp(-0.94, -0.26, y)) : floorColor(F, v);
    return { v, c, y };
  };
  function face(a, d, e) {
    if (!wet || Math.min(a.y, d.y, e.y) < WOODS.waterY + 0.02) b.tri(a.v, d.v, e.v, a.c, d.c, e.c);
  }
  for (const cell of F.grid.cells) {
    const q = cell.map(i => ({ ...F.grid.verts[i], y: 0 }));
    const g = Array.from({ length: 9 }, (_, i) => sample(inQuad(q, (i % 3) / 2, Math.floor(i / 3) / 2)));
    for (const i of [0, 1, 3, 4]) {
      face(g[i], g[i + 1], g[i + 4]);
      face(g[i], g[i + 4], g[i + 3]);
    }
  }
  return b;
}

export const ground = F => terrain(F, false);

export function water(F) {
  const material = new MeshStandardMaterial({
    vertexColors: true, flatShading: true, transparent: true, opacity: 0.85, roughness: 0.19, metalness: 0.05,
  });
  const mesh = new Mesh(terrain(F, true).geometry(), material);
  mesh.receiveShadow = true;
  mesh.position.y = WOODS.waterY;
  return { mesh, update(t) { mesh.position.y = WOODS.waterY + 0.012 * Math.sin(1.1 * t); } };
}

// ท่อนไม้ปลายเรียว มีหน้าตัดทั้งสองด้าน
function rod(b, a, e, r, end, color, cap = color, n = 6) {
  const axis = new Vector3().subVectors(e, a).normalize();
  const u = new Vector3(Math.abs(axis.y) > 0.9 ? 1 : 0, 1, 0).cross(axis).normalize();
  const v = new Vector3().crossVectors(axis, u);
  const ring = (p, size) => Array.from({ length: n }, (_, i) => new Vector3().copy(p)
    .addScaledVector(u, size * Math.cos(tau * i / n)).addScaledVector(v, size * Math.sin(tau * i / n)));
  const lo = ring(a, r), hi = ring(e, end);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.quad(lo[i], lo[j], hi[j], hi[i], tint(color, 0.87 + 0.22 * noise(i, r)));
    b.tri(a, lo[j], lo[i], cap);
    b.tri(e, hi[i], hi[j], cap);
  }
}

function sapling(b, p, { size: s, seed, kind }) {
  const k = noise(seed, 2), dead = noise(seed, 9) < 0.08, pine = kind === 'pine';
  const top = radial(p, seed, s * (0.08 + 0.26 * k), s * (1.55 + k * 0.64));
  const trunk = dead ? rgb('#8e7a60') : mix(bark, wood, noise(seed, 6));
  rod(b, up(p, -0.22), top, 0.21 * s, 0.095 * s, trunk, dead ? cut : trunk);
  if (pine && !dead) {
    const c = mix(rgb('#214f42'), rgb('#517838'), noise(seed, 7));
    for (let i = 0; i < 3; i++) {
      const at = lerp3(p, top, 0.44 + 0.32 * i);
      b.cone(at, (0.92 - 0.18 * i) * s, (1.58 - 0.16 * i) * s, 8, tint(c, 0.8 + i * 0.23), seed + i);
    }
    return;
  }
  const c = mix(rgb('#396338'), rgb('#859939'), noise(seed, 3));
  for (let i = 0; i < 3; i++) {
    const a = seed + i * 2.4, fork = lerp3(p, top, 0.56 + i * 0.14);
    const tip = radial(fork, a, s * (0.64 - 0.12 * i), s * (0.55 + 0.24 * i));
    rod(b, fork, tip, 0.094 * s, 0.04 * s, trunk, cut, 5);
    if (dead) rod(b, lerp3(fork, tip, 0.58), radial(tip, a + 2, 0.33 * s, 0.16 * s), 0.04, 0.016, trunk);
    else b.lump(up(tip, -0.22 * s), s * (0.7 + 0.09 * i), s * 0.94, tint(c, 0.76 + i * 0.24), a, 7);
  }
}

function elder(b, p, s, F) {
  const knee = add(p, -0.16 * s, 0.84 * s, 0.1 * s), crown = add(p, 0.12 * s, 1.5 * s, 0);
  rod(b, up(p, -0.24), knee, 0.37 * s, 0.23 * s, bark, bark, 9);
  rod(b, knee, crown, 0.26 * s, 0.17 * s, wood);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, root = radial(p, a, s * (0.54 + 0.27 * noise(i)));
    root.y = F.height(root.x, root.z) - 0.05;
    const bend = radial(p, a + 0.33, 0.36 * s, 0.19);
    rod(b, up(p, 0.76), bend, 0.29, 0.18, bark);
    rod(b, bend, root, 0.18, 0.045, bark);
    b.lump(up(bend, 0.09), 0.23, 0.15, moss, i);
    b.lump(radial(lerp3(p, knee, i / 10), 1.6 + 0.5 * Math.sin(i), 0.74 - i * 0.03), 0.2, 0.38, moss, a);
    const fork = radial(crown, a, s * 0.59, 0.32 * (i % 3));
    const tip = radial(fork, a - 0.52, s * 0.35, 0.5 + noise(i, 3));
    rod(b, lerp3(knee, crown, i / 9), fork, 0.24, 0.15, bark);
    rod(b, fork, tip, 0.16, 0.08, wood);
    b.lump(up(tip, -0.28), 1.35, 1.48, mix(moss, rgb('#305a38'), noise(i, 8)), a, 8);
  }
}

function fronds(b, p, r, seed, c) {
  for (let i = 0; i < 10; i++) {
    const a = seed + i * 2.4, k = noise(seed, i), mid = radial(p, a, r * 0.52, r * 0.77);
    const tip = radial(p, a, r * (1.2 - 0.6 * k), r * (0.46 + k));
    const left = radial(mid, a + Math.PI / 2, r * 0.18), right = radial(mid, a - Math.PI / 2, r * 0.18);
    const vein = up(mid, 0.09 * r);
    b.quad(left, tip, vein, p, tint(c, 0.72 + k * 0.32));
    b.quad(right, p, vein, tip, tint(c, 1 + k * 0.33));
  }
}

/** พื้นป่า (เศษใบไม้ เฟิร์น พุ่มเล็ก) · fallback = true วาดต้นไม้ low-poly เดิมด้วย (ใช้เมื่อโหลด glb TreeGen ไม่ได้) */
export function trees(F, fallback = false) {
  const b = new Bucket();
  for (const t of fallback ? F.trees : []) {
    const p = pt(t.x, F.height(t.x, t.z), t.z), seed = t.index;
    if (t.kind === 'old') elder(b, p, 2.2, F);
    else sapling(b, p, { kind: t.kind, seed, size: 0.8 + t.h * 0.07 });
  }
  for (let i = 0; i < 2600; i++) {
    const coord = j => (noise(i + F.seed, j) * 2 - 1) * (WOODS.half - 0.4);
    const x = coord(1), z = coord(2), p = pt(x, F.height(x, z), z);
    if (yard(p) < 1 || F.trailOf(p) <= 1.1 || F.streamOf(p) <= 1.4 || F.isWet(x, z)) continue;
    if (F.finds.some(q => dist(p, q) < 0.56) || F.trees.some(t => dist(p, t) < t.r + 0.1)) continue;
    const k = noise(i, 4), r = 0.18 + noise(i, 5) * 0.19;
    if (k < 0.21) fronds(b, up(p, -0.04), r, i, moss);
    else if (k < 0.36) b.lump(up(p, -0.08), r, r * 1.5, rgb('#506f32'), i);
    else litter(b, p, i, F);
  }
  return b;
}

function litter(b, p, seed, F) {
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 2.4, q = radial(p, a, 0.34 * noise(seed, i));
    q.y = F.height(q.x, q.z) + 0.025;
    b.quad(radial(q, a, 0.12), radial(q, a - 1.57, 0.045), radial(q, a, -0.08), radial(q, a + 1.57, 0.045, 0.024),
      mix(wood, rgb('#c49840'), noise(i, seed)));
  }
}

export function bridge() {
  const b = new Bucket(), { x, z, len, y } = SPOT.bridge, h = len / 2;
  const section = [[0,-0.42],[0,0.42],[-0.21,0.53],[-0.56,0.35],[-0.66,0],[-0.56,-0.35],[-0.21,-0.53]];
  section.forEach(([dy, dz], i) => {
    const [ey, ez] = section[(i + 1) % section.length];
    b.quad(pt(-h,dy,dz), pt(-h,ey,ez), pt(h,ey,ez), pt(h,dy,dz), i ? tint(bark, 0.84 + noise(i)) : wood);
    for (const s of sides) {
      const a = pt(s*h,dy,dz), e = pt(s*h,ey,ez);
      b.tri(pt(s*h,-0.3,0), s > 0 ? a : e, s > 0 ? e : a, cut);
    }
  });
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? -1 : 1, k = noise(i, 4);
    const root = pt(-h + 0.26, -0.17, s * 0.36), tip = pt(-h + k * 0.68, k * 0.72, s * (0.65 + noise(i) * 0.56));
    rod(b, root, tip, 0.18, 0.048, bark, cut);
    const start = pt(-h + noise(i, 6) * len, 0.003, s * k * 0.4);
    b.tri(start, add(start, 0, 0, 0.028), add(start, Math.min(h - start.x, 0.74), 0, 0.01), cut);
  }
  for (const s of sides) rod(b, pt(s*0.6,-0.24,s*0.34), pt(s*0.87,0.22,s*0.77), 0.115, 0.08, bark, cut);
  return place(b, pt(x, WOODS.waterY + y, z));
}

export function blockade() {
  const b = new Bucket(), { x, z } = SPOT.deep;
  for (let i = 0; i < 3; i++) {
    const s = i % 2 ? -1 : 1, a = pt(-0.76*s, 0.35 + i*0.47, -2.6), e = pt(s, 0.54 + i*0.32, 2.55);
    rod(b, a, e, 0.48, 0.34, i === 1 ? wood : bark, cut, 9);
    for (let j = 0; j < 8; j++) {
      const p = lerp3(a, e, (j + 0.4) / 8), tip = radial(p, i + j*2.4, 0.92, 0.6 + noise(j, i));
      rod(b, p, tip, 0.16, 0.044, bark, cut);
      rod(b, lerp3(p, tip, 0.55), radial(tip, j, 0.58), 0.075, 0.03, wood, cut);
    }
  }
  return place(b, pt(x, height(x,z), z));
}

export function homeSign() {
  const b = new Bucket(), x = SPOT.enter.x + 1.2, z = SPOT.enter.z - 1.2;
  b.box(pt(0,-0.18,0), 0.13, 1.6, 0.13, bark, 0, cut);
  b.box(pt(0,0.93,0.1), 0.86, 0.28, 0.1, wood, 0, cut);
  for (const s of sides) {
    const a = pt(-0.41,0.78,0.1 + s*0.05), e = up(a,0.58), tip = add(a,-0.35,0.29,0);
    b.tri(tip, s > 0 ? a : e, s > 0 ? e : a, cut);
    b.beam(add(tip,0.37,0,0.01*s), add(tip,0.98,0,0.01*s), 0.032, cream);
  }
  b.quad(pt(-0.76,1.07,0.05), pt(-0.76,1.07,0.15), pt(-0.41,1.36,0.15), pt(-0.41,1.36,0.05), cut);
  return place(b, pt(x, height(x,z), z));
}

function cabin(b, w, d) {
  const plank = i => mix(rgb('#586754'), wood, noise(i, 2));
  b.box(pt(0,-0.15,0), S.w, 0.21, S.d, bark);
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * 0.3, c = plank(i);
    b.box(pt(x,0,-d), 0.296, 2.22, 0.12, c);
    if (Math.abs(x) < 0.6) continue;
    const window = x > 0.8 && x < 1.85;
    b.box(pt(x,0,d), 0.296, window ? 0.86 : 2.22, 0.12, c);
    if (window) b.box(pt(x,1.82,d), 0.296, 0.4, 0.12, c);
  }
  for (const s of sides) {
    for (let i = -5; i <= 5; i++) {
      b.box(pt(s*w,0,i*0.304), 0.12, 2.89 - 0.126*Math.abs(i), 0.3, plank(i));
    }
    for (const x of [-w, -0.6, 0.6, w]) b.box(pt(x,-0.14,s*d), 0.16, 2.4, 0.19, bark);
    b.box(pt(0,2.02,s*d), S.w, 0.21, 0.2, wood);
    b.beam(pt(-w,2.27,s*d), pt(w,2.27,s*d), 0.068, bark);
  }
  b.box(pt(1.35,0.84,d), 1.12, 0.085, 0.32, wood);
  b.box(pt(1.29,0.79,d-0.51), 1.42, 0.12, 0.68, wood, 0, cut);
  for (const x of [0.76,1.83]) b.box(pt(x,0,d-0.51), 0.12, 0.79, 0.56, bark);
  b.box(pt(1.58,0.91,d-0.54), 0.4, 0.21, 0.24, rust, 0, iron);
  rod(b, pt(1,0.91,d-0.48), pt(1,1.18,d-0.48), 0.09, 0.09, zinc, iron);
}

function roof(b, w, d) {
  const pitch = (w + 0.3) / 24;
  for (const s of sides) {
    for (let i = -24; i < 24; i++) {
      if (s > 0 && i >= -15 && i < -7) continue;
      const sag = j => s > 0 ? 0.85 * ramp(8, 4, Math.abs(j + 11)) : 0;
      const at = (j, z) => pt(j*pitch, 2.98 - 0.41*z + (j%2 ? 0.045 : 0) - sag(j)*(1-z/2), s*z);
      const a = at(i,0), e = at(i+1,0), f = at(i+1,d+0.3), g = at(i,d+0.3);
      const c = mix(rust, zinc, noise(Math.floor(i/4), s) ** 3);
      b.quad(a,g,f,e,c);
      b.quad(e,f,g,a,c);
    }
    b.beam(pt(-1.4,2.94,0), pt(-1.4,2.12,s*2), 0.055, bark);
  }
  b.box(pt(0,2.96,0), S.w + 0.64, 0.1, 0.16, rust);
}

function doorway(b, open, z) {
  const door = new Bucket();
  for (let i = 0; i < 6; i++) {
    door.box(pt(i*0.17+0.085,0,0), 0.165, open && i === 5 ? 1.43 : 1.91, 0.09, tint(wood, 0.68 + 0.13*i));
  }
  for (const y of [0.29,1.54]) door.box(pt(0.51,y,0.06), 1, 0.13, 0.065, bark);
  door.beam(pt(0.08,0.4,0.06), pt(0.92,1.54,0.06), 0.056, wood);
  if (open) for (let i = 1; i < door.pos.length; i += 3) door.pos[i] -= 0.08 * door.pos[i-1];
  b.model({ parts: { door } }, pt(-0.51,0.08,z+0.06), 1, open ? -1.97 : 0);
  if (open) return;
  for (let i = -8; i <= 8; i++) {
    const p = pt(i*0.078, 0.94 + 0.003*i*i, z+0.21);
    const loop = [add(p,-0.062,0,0), up(p,0.047), add(p,0.062,0,0), up(p,-0.047)];
    loop.forEach((q,j) => b.beam(q, loop[(j+1)%4], 0.014, i%2 ? zinc : iron));
  }
  b.box(pt(0,0.77,z+0.22), 0.2, 0.19, 0.11, rgb('#e1a338'));
}

function tankAndVines(b, w, d) {
  const tank = pt(-w-0.61,-0.14,0.58);
  rod(b, tank, up(tank,1.96), 0.55, 0.55, zinc, iron, 12);
  for (const y of [0.34,1.05,1.87]) rod(b, up(tank,y), up(tank,y+0.08), 0.57, 0.57, rust, rust, 12);
  rod(b, up(tank,1.92), up(tank,2.42), 0.077, 0.077, iron);
  rod(b, up(tank,2.42), add(tank,0.68,2.42,0), 0.077, 0.077, iron);
  for (let i = 0; i < 6; i++) {
    let prev = pt(i < 4 ? -w + i*0.31 : w - (i-4)*0.18,2.25,d+0.31);
    for (let j = 1; j <= 6 + noise(i)*10; j++) {
      const next = add(prev,0.08*Math.sin(i+j),-0.13,j === 1 ? -0.16 : 0);
      b.beam(prev,next,0.022,moss);
      b.lump(next,0.125,0.14,tint(moss,0.58 + noise(i,j)),j,5);
      prev = next;
    }
  }
}

export function station(open) {
  const b = new Bucket(), w = S.w/2, d = S.d/2;
  cabin(b,w,d);
  roof(b,w,d);
  doorway(b,open,d);
  tankAndVines(b,w,d);
  return place(b, pt(S.x,height(S.x,S.z),S.z));
}

export function find(kind, seed = 0) {
  const b = new Bucket(), origin = pt(0,0,0);
  if (kind === 'herb') fronds(b, origin, 0.28, seed, rgb('#95df38'));
  for (let i = 0; i < 4; i++) {
    const k = noise(seed,i), p = radial(origin,i*2.4,i ? 0.17 : 0), h = i ? 0.11 + 0.08*k : 0.27;
    if (kind === 'mushroom') {
      rod(b,p,up(p,h),0.045,0.031,cream);
      b.lump(up(p,h),i ? 0.103 : 0.146,0.108,mix(rgb('#c4511e'),rgb('#ffac38'),k),seed+i,8);
    } else if (kind === 'herb') {
      const tip = up(p,0.31 + k*0.13);
      rod(b,p,tip,0.014,0.009,moss);
      b.lump(tip,0.065,0.06,cream,i);
    } else if (kind === 'stick') {
      const a = pt(-0.29,0.035+i*0.034,(k-0.5)*0.24), e = pt(0.25+k*0.09,0.06+i*0.029,0.12-i*0.07);
      rod(b,a,e,0.04,0.027,tint(wood,1.25+k),cut);
      rod(b,lerp3(a,e,0.62),add(e,-0.06,0.065,0.14),0.023,0.012,wood,cut);
    }
  }
  if (kind === 'scrap') {
    b.box(origin,0.48,0.07,0.34,rust);
    rod(b,pt(-0.11,0.07,0),pt(-0.11,0.16,0),0.067,0.067,iron,zinc);
    rod(b,pt(0.08,0.07,0),pt(0.08,0.27,0),0.083,0.083,zinc,iron,8);
    rod(b,pt(0.08,0.22,0),pt(0.28,0.22,0),0.072,0.072,rust,iron,8);
  }
  return b;
}
