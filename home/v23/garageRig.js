// garageRig.js — ภาพเครื่องปั่นไฟมือหมุนที่ปั๊มน้ำมันเก่า จากโมเดล Blender bl_garage.generator (rig ของ machines3d.js)
// ช่องตาม MACHINE.generator.needs = [alternator, crank, belt, copper_wire] · หน้าเครื่องหัน +z · หลอดไฟห้อยจากเสาหลังคาที่ชิ้น socket
// จุดหมุนอ่านจากกรอบของชิ้น : fly/pulley = กลางชิ้น · loose = บนสุด · needle = ล่างสุด
import { Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, PointLight } from 'three';
import { meshOf, partsOf } from './machineParts.js';

const pt = (x, y, z) => ({ x, y, z });
const BULB_R = 0.04, LIGHT_RANGE = 6, BELT_SHAKE = 0.003, TURN = 4.2;

/** กรอบของชิ้น → { min, max, mid } */
function bounds(part) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < part.pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], part.pos[i]); hi[k] = Math.max(hi[k], part.pos[i]); }
  return { min: pt(...lo), max: pt(...hi), mid: pt((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2) };
}
/** แสงฉาก → ความมืด 0–1 (rig ไม่ได้รับ dark ตรง ๆ จึงอ่านจากสีฟ้าของฉาก) */
function darkOf(root) {
  let s = root; while (s.parent) s = s.parent;
  const c = s.background; if (!c?.isColor) return 0;
  return Math.max(0, Math.min(1, (0.72 - (c.r * 0.3 + c.g * 0.59 + c.b * 0.11)) / 0.5));
}
/** จุดสำคัญของเครื่องจากกรอบชิ้น */
function anchors(model) {
  const B = Object.fromEntries(Object.entries(model.parts).map(([n, p]) => [n, bounds(p)]));
  const fly = B.fly.mid, pull = B.pulley.mid, R = (B.fly.max.x - B.fly.min.x) / 2, s = B.socket, l = B.loose, n = B.needle, a = B.alt;
  return {
    fly, pull, R, r: (B.pulley.max.x - B.pulley.min.x) / 2,
    bulb: pt(s.mid.x, s.min.y - BULB_R * 0.6, s.mid.z), loose: pt(l.mid.x, l.max.y, l.mid.z), needle: pt(n.mid.x, n.min.y, n.mid.z),
    tip: [a.max.x, a.max.y, a.max.z], alt: a.mid, wireAt: pt(B.wire.max.x, (B.wire.min.y + B.wire.max.y) / 2, B.wire.min.z),
  };
}
/** หลอดไฟ + แสง : วัสดุเรืองแสงของตัวเอง */
function lamp(root, at) {
  const glass = new MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffb347', emissiveIntensity: 0, roughness: 0.3 });
  const bulb = new Mesh(new IcosahedronGeometry(BULB_R, 1), glass); bulb.position.set(at.x, at.y, at.z);
  const light = new PointLight('#ffb35c', 0, LIGHT_RANGE, 1.4); light.position.set(at.x, at.y - 0.06, at.z);
  root.add(bulb, light);
  return { glass, light };
}
/** ชิ้นของโมเดล (จุดหมุนที่ at) ใส่ใน parent */
function piece(model, mat, names, parent, at = null) {
  const m = meshOf(partsOf(model, names, at ?? pt(0, 0, 0)), mat);
  if (at) m.position.set(at.x, at.y, at.z);
  parent.add(m); return m;
}

export function garageRig({ art, mat }) {
  const model = art.bl_garage.generator, root = new Group(), A = anchors(model);
  piece(model, mat, ['frame', 'socket'], root);
  const fly = piece(model, mat, ['fly'], root, A.fly), crank = meshOf(partsOf(model, ['crank'], A.fly), mat), alt = piece(model, mat, ['alt'], root);
  fly.add(crank);
  const pulley = piece(model, mat, ['pulley'], root, A.pull), belt = piece(model, mat, ['belt'], root), snapped = piece(model, mat, ['belt_snapped'], root);
  const wire = piece(model, mat, ['wire'], root), loose = piece(model, mat, ['loose'], root, A.loose), dial = piece(model, mat, ['needle'], root, A.needle);
  const { glass, light } = lamp(root, A.bulb);
  let phase = 0, humIn = 0, turns = 0, flick = 0;
  return {
    root, exhaust: [A.pull.x, A.pull.y + 0.05, A.pull.z - 0.1],
    slots: [[A.alt.x, A.alt.y, A.alt.z], [A.fly.x + A.R * 0.72, A.fly.y, A.fly.z + 0.12], [(A.fly.x + A.pull.x) / 2, (A.fly.y + A.pull.y) / 2, A.fly.z], [A.wireAt.x, A.wireAt.y, A.wireAt.z]],
    sync(s) {
      alt.visible = pulley.visible = s.fit[0]; crank.visible = s.fit[1];
      belt.visible = s.fit[2]; snapped.visible = !s.fit[2]; wire.visible = s.fit[3]; loose.visible = !s.fit[3];
    },
    update(dt, t, run, fx) {
      phase += dt * run * TURN;
      fly.rotation.z = -phase; pulley.rotation.z = -phase * (A.R / A.r);
      loose.rotation.set(0.12 * Math.sin(t * 1.3), 0, 0.15 * Math.sin(t * 0.9 + 1));
      belt.position.set(0, run * BELT_SHAKE * Math.sin(t * 61), 0);
      dial.rotation.z = 0.9 - run * 1.6 + run * 0.06 * Math.sin(t * 23);
      if (Math.floor(phase / (Math.PI * 2)) !== turns) { turns = Math.floor(phase / (Math.PI * 2)); if (run > 0.2) fx.sound('creak', 0.6 * run); }
      if ((humIn -= dt) < 0 && run > 0.3) { humIn = 0.45; fx.sound('hum', 0.9 * run); }
      if (run > 0.4 && Math.random() < dt * 2.6 * run) { fx.sparks(A.tip, 3, '#9fd8ff'); fx.sound('zap', 0.35); }
      const want = run > 0.55 ? Math.min(1, (run - 0.55) * 3) : 0;
      if ((flick -= dt) < 0) flick = 0.05 + Math.random() * 0.08;
      const lit = want * (run < 0.97 && flick < 0.06 ? 0.15 + 0.5 * Math.random() : 1), dark = darkOf(root);
      glass.emissiveIntensity = lit * (1.6 + dark * 2.4); light.intensity = lit * (2.5 + dark * 9);
    },
  };
}
