// valleyGrass.js — หญ้าบนแผนที่ใหญ่ : สองวงรอบตัวเรา วงใกล้กอละเอียด วงกลางกอหยาบบางตาคลุมต่อออกไป · ปลูกเป็นแปลง แปลงที่ไกลคืนที่ให้แปลงใหม่ · ดูเฉย ๆ ไม่ซ่อนตัว
import { Color, Float32BufferAttribute, InstancedMesh, Object3D, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { VALLEY_GRASS as G, VALLEY_TUFT as T } from './configValley.js';
import { clump } from './forestGrassGeo.js';
import { landY, tilt } from './valleyLand.js';
import { built, laneAt, onDam, waterAt, waterY } from './valleyPlan.js';
import { onRelic } from './valleyRelics.js';
import { inThicket } from './valleyMeadow.js';
import { tuftMaterial } from './valleyTuft.js';
import { cover } from './valleyWoods.js';

const _pose = new Object3D(), _tint = new Color(), SHADE = new Color(...T.wood);

/** กอในช่องหนึ่ง · null = ไม่ขึ้น (ทาง น้ำ อาคาร หน้าผา) */
function plot(x, z, rng, bare, tallAt) {
  const way = laneAt(x, z), w = waterAt(x, z), [gx, gz] = tilt(x, z), y = landY(x, z);
  if ((way && way.edge < G.keep) || (w && w.edge < G.bank) || Math.hypot(gx, gz) > G.steep || waterY(x, z) > y || built(x, z) || onDam(x, z) || onRelic(x, z) || bare(x, z)) return null;
  const rank = (!way || way.edge > 1) && inThicket(x, z), [lo, hi] = rank ? G.high : G.low;
  return { y, gx, gz, tall: (lo + (hi - lo) * rng()) * (0.8 + 0.4 * soft(x * 0.9, z * 0.9, G.seed + 3)) * tallAt(x, z), wide: rank ? 1.05 : 0.72, rank };
}
/** สีของกอ : ชุดเดียวกับทุ่งล่าสัตว์ พงสูงเข้มกว่าหญ้าเตี้ย ใต้ร่มไม้คล้ำลง */
function tint(x, z, t, rng) {
  const [from, more] = t.rank ? G.ink.high : G.ink.low;
  return _tint.setScalar(1).lerp(SHADE, 0.55 * Math.min(1, cover(x, z) * 1.3)).multiplyScalar(from + more * rng());
}
/** วงหญ้าหนึ่งวง : o = { tallOnly เฉพาะพงสูง, plot ขนาดแปลง, cell ช่องละกอ, reach, from, perFrame, grow คูณขนาด } · pick(ระยะ) → { geo, mat, shadow } */
function ring(v, o, pick, bare, tallAt) {
  const side = Math.round(o.plot / o.cell), lots = side * side, plots = new Map(), spare = [], outer = o.reach + o.plot * 0.71, inner = Math.max(0, (o.from ?? 0) - o.plot * 0.71);
  const gap = (a, b, p) => Math.hypot((a + 0.5) * o.plot - p.x, (b + 0.5) * o.plot - p.z);
  function plant(mesh, a, b) {
    const rng = makeRng(G.seed + a * 7919 + b * 104729 + side); let n = 0;
    for (let k = 0; k < lots; k++) {
      const x = a * o.plot + (k % side + rng()) * o.cell, z = b * o.plot + (Math.floor(k / side) + rng()) * o.cell, turn = rng() * Math.PI * 2, t = o.tallOnly && !inThicket(x, z) ? null : plot(x, z, rng, bare, tallAt);
      if (!t) continue;
      const wide = t.wide * o.grow * (0.85 + rng() * 0.3);
      _pose.position.set(x, t.y - T.sink, z); _pose.rotation.set(Math.atan(t.gz) * 0.6, turn, -Math.atan(t.gx) * 0.6, 'XZY'); _pose.scale.set(wide, t.tall + T.sink, wide); _pose.updateMatrix();
      mesh.setMatrixAt(n, _pose.matrix); mesh.setColorAt(n++, tint(x, z, t, rng));
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (n) mesh.computeBoundingSphere();
  }
  function dress(o2, eye) { const d = gap(o2.a, o2.b, eye), look = pick(d); o2.mesh.geometry = look.geo; o2.mesh.material = look.mat; o2.mesh.receiveShadow = look.shadow; o2.mesh.visible = o2.mesh.count > 0 && d >= inner; }
  function open(a, b, eye) {
    const mesh = spare.pop() ?? new InstancedMesh(pick(0).geo, pick(0).mat, lots), one = { a, b, mesh };
    mesh.name = 'valleyGrass'; dress(one, eye); plant(mesh, a, b); v.scene.add(mesh); plots.set(`${a},${b}`, one);
  }
  function missing(eye) {
    const out = [], span = Math.ceil(outer / o.plot), ca = Math.floor(eye.x / o.plot), cb = Math.floor(eye.z / o.plot);
    for (let a = ca - span; a <= ca + span; a++) for (let b = cb - span; b <= cb + span; b++) { const d = gap(a, b, eye); if (d <= outer && d >= inner && !plots.has(`${a},${b}`)) out.push({ a, b, d }); }
    return out.sort((m, n) => m.d - n.d);
  }
  let ready = false;
  /** ปลูกใหม่เฉพาะแปลงที่แตะวงเหล่านี้ */
  function redo(rings) {
    const near = (p, c) => Math.abs((p.a + 0.5) * o.plot - c.x) < o.plot / 2 + c.r && Math.abs((p.b + 0.5) * o.plot - c.z) < o.plot / 2 + c.r;
    for (const p of plots.values()) if (rings.some((c) => near(p, c))) plant(p.mesh, p.a, p.b);
  }
  return { redo, grow(eye) {
    for (const [id, p] of plots) { const d = gap(p.a, p.b, eye); if (d > outer + 2 || d < inner - o.plot) { v.scene.remove(p.mesh); spare.push(p.mesh); plots.delete(id); } }
    const todo = missing(eye), n = ready ? o.perFrame : todo.length; ready = true;
    for (const p of todo.slice(0, n)) open(p.a, p.b, eye);
    for (const p of plots.values()) dress(p, eye);
  } };
}
/** ตัวตรวจว่าอยู่ในวงใดวงหนึ่งไหม แบ่งตามช่องให้ค้นเร็ว */
function ringIndex(rings) {
  const bins = new Map(), of = (n) => Math.floor(n / 4), hit = (c, x, z) => Math.hypot(c.x - x, c.z - z) < c.r;
  for (const c of rings) for (let i = of(c.x - c.r); i <= of(c.x + c.r); i++) for (let j = of(c.z - c.r); j <= of(c.z + c.r); j++) { const id = `${i},${j}`; bins.set(id, [...(bins.get(id) ?? []), c]); }
  return (x, z) => (bins.get(`${of(x)},${of(z)}`) ?? []).some((c) => hit(c, x, z));
}

/** ความเร็วของเรา → ตัวคูณระยะทรงละเอียด : ควบม้าเร็วแล้วมองใบไม่ทัน ลดงานลง · เปลี่ยนช้า ๆ กันกระพริบ */
function rushOf(v) {
  const R = G.rush, was = { x: 0, z: 0, t: 0 }; let k = 0;
  return (p) => {
    const t = v.time.value, dt = t - was.t; if (dt <= 0) return 1 - (1 - R.look) * k;
    const speed = Math.hypot(p.x - was.x, p.z - was.z) / dt; Object.assign(was, { x: p.x, z: p.z, t });
    k += (Math.max(0, Math.min(1, (speed - R.from) / (R.to - R.from))) - k) * R.ease;
    return 1 - (1 - R.look) * k;
  };
}
/** กอทรงเดียวกับทุ่งล่าสัตว์ สูงเต็ม 1 หน่วยพอดี · แสงตกเหมือนพื้น */
function reeds(blades, segments = 2) {
  const geo = clump({ blades, segments }), n = geo.attributes.position.count, up = new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  geo.computeBoundingBox(); geo.scale(1, 1 / geo.boundingBox.max.y, 1); geo.setAttribute('normal', new Float32BufferAttribute(up, 3));
  return geo;
}
/** fixed = วงที่หญ้าไม่ขึ้นเลย · sparse(x, z) = จุดที่เว้นให้เห็นดิน · zone = เขตพื้นของแผนที่สุ่ม { tall(x, z) คูณความสูง, dress(วัสดุ) } · → { update(at), clear(วงของที่วางทั้งหมด, วงที่เปลี่ยน) ปลูกรอบวงที่เปลี่ยนใหม่ } */
export function createValleyGrass(v, fixed = [], sparse = () => false, zone = { tall: () => 1, dress: (mat) => mat }) {
  const never = ringIndex(fixed); let placed = [];
  const bare = (x, z) => sparse(x, z) || never(x, z) || placed.some((c) => Math.hypot(c.x - x, c.z - z) < c.r);
  const N = v.coarse ? { ...G, ...G.touch } : G, rush = rushOf(v), zoom = v.coarse ? G.touchLook : 1; let sharp = zoom;
  const player = new Vector2(), spot = new Vector2(), rich = v.quality.blades / 36, blades = (n) => Math.max(6, Math.round(n * rich));
  const M = v.coarse ? { ...G.mid, ...G.midTouch } : G.mid, F = v.coarse ? { ...G.far, ...G.farTouch } : G.far, end = (o) => [o.reach - o.fade, o.reach];
  const grass = (from, o, key) => zone.dress(tuftMaterial(v, player, spot, [...from, ...end(o)], key, G.root)), near = grass([-2, -1], N, 'near'), lit = near.clone();   // ใกล้มากรับเงา ใช้วัสดุแยก
  lit.onBeforeCompile = near.onBeforeCompile; lit.customProgramCacheKey = near.customProgramCacheKey;
  const looks = G.looks.map(([far, count, shadow]) => ({ far, geo: reeds(blades(count)), mat: shadow ? lit : near, shadow }));
  const mid = { geo: reeds(blades(M.blades)), mat: grass([N.reach - N.fade, N.reach - 2], M, 'wide'), shadow: false }, far = { geo: reeds(F.blades, 1), mat: grass([M.reach - M.fade, M.reach - 4], F, 'far'), shadow: false };
  const rings = [ring(v, { ...N, grow: 1 }, (d) => looks.find((l) => d < l.far * sharp), bare, zone.tall), ring(v, { ...M, from: N.reach - N.fade }, () => mid, bare, zone.tall), ring(v, { ...F, from: M.reach - M.fade, tallOnly: true }, () => far, bare, zone.tall)];
  return { clear(list, changed) { placed = list; for (const r of rings) r.redo(changed); }, update(p) {
    sharp = zoom * rush(p); player.set(p.x, p.z); spot.set(p.x - Math.sin(v.cam.yaw) * G.lead, p.z - Math.cos(v.cam.yaw) * G.lead);
    const eye = { x: spot.x, z: spot.y }; for (const r of rings) r.grow(eye);
  } };
}
