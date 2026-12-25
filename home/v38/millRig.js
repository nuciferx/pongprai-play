// millRig.js — กังหันน้ำจากโมเดล Blender art.bl_mill.mill_wheel (tools/art/blender/mill_wheel.py) · ตามสัญญา rig ใน machines3d.js
// ช่องตาม MACHINE.mill.needs = [plank, plank, gear, rope] : ใบพาย 2 ใบที่หาย · เฟืองนอนเหนือหินโม่ · เชือกรั้งเพลา
// กังหันหมุนรอบแกน x (ล่างไปตามน้ำ +z) → เพลา → เฟืองตั้ง (drive) → เฟืองนอน (gear) + หินโม่บน (stone) หมุนรอบแกนตั้ง
import { Group } from 'three';
import { meshOf, partsOf } from './machineParts.js';
import { MILL } from './millPlan.js';

const M = 0.46, tau = 2 * Math.PI, step = tau / 12;
const pt = (x, y, z) => ({ x, y, z });
/** ค่าจาก mill_wheel.py (เมตรของ Blender) แปลงเป็นหน่วยเกม : (x, y, z) → (x, z, −y) × 0.46 */
const HUB = pt(-2.72 * M, 1.37 * M, 0), SPIN = pt(0.15 * M, 1.37 * M, 1.05 * M);
const R_MID = 1.675 * M, R_OUT = 2.0 * M, MISSING = [0, 2], ROPE = [-1.35 * M, 1.96 * M, -0.375 * M];
const TURN = 0.5, GEAR_RATIO = 2.3;   // รอบต่อวินาทีของกังหันเมื่อเดินเต็มที่ · ทดรอบไปหินโม่

function build(model, mat) {
  const root = new Group(), piece = (names, at = pt(0, 0, 0), parent = root) => {
    const m = meshOf(partsOf(model, names, at), mat); m.position.set(at.x, at.y, at.z); parent.add(m); return m;
  };
  piece(['frame']);
  const drum = piece(['drum'], HUB);
  const boards = ['board0', 'board1'].map((n) => piece([n], HUB, root));
  boards.forEach((b) => { root.remove(b); b.position.set(0, 0, 0); drum.add(b); });
  const drive = piece(['drive'], HUB), gear = piece(['gear'], SPIN), stone = piece(['stone'], SPIN);
  return { root, drum, boards, drive, gear, stone, rope: piece(['rope']), torn: piece(['torn']), crop: piece(['crop']) };
}

function spray(fx, angle, splash) {
  const x = HUB.x + (Math.random() - 0.5) * 0.5;
  const w = fx.world([x, splash ? MILL.water : HUB.y - R_OUT * Math.cos(angle), R_OUT * Math.sin(angle)]);
  fx.spawn({ x: w.x, y: w.y, z: w.z, vx: (Math.random() - 0.5) * 1.2, vy: splash ? 0.8 + Math.random() * 1.4 : -0.3,
    vz: 0.3 + Math.random() * 0.8, life: 0.45, grav: 9, size: 0.014 + Math.random() * 0.018, color: '#c6f4fa' });
}

export function millRig({ art, mat }) {
  const m = build(art.bl_mill.mill_wheel, mat), dustAt = [SPIN.x + 0.22, 0.5, SPIN.z + 0.2];
  const slots = MISSING.map((i) => [HUB.x, HUB.y + R_MID * Math.cos(i * step), R_MID * Math.sin(i * step)]);
  let phase = 0, dust = 0;
  return {
    root: m.root, slots: [...slots, [SPIN.x, SPIN.y, SPIN.z], ROPE], exhaust: null,   // กังหันน้ำไม่มีควันตอนติดเครื่อง
    sync(s) {
      m.boards.forEach((b, i) => { b.visible = s.fit[i]; });
      m.gear.visible = s.fit[2]; m.rope.visible = s.fit[3]; m.torn.visible = !s.fit[3];
      m.crop.visible = s.load > 0;
    },
    update(dt, t, run, fx) {
      const old = phase;
      phase += dt * run * tau * TURN;
      m.drum.rotation.x = -phase + 0.024 * Math.sin(t * 2.1) * (1 - run);
      m.drive.rotation.x = -phase;
      m.gear.rotation.y = m.stone.rotation.y = phase * GEAR_RATIO;
      if (run < 0.1) return;
      if (Math.floor(phase / tau) !== Math.floor(old / tau)) fx.sound('creak', 0.58 * run);
      if (Math.floor(phase / step) !== Math.floor(old / step)) {
        if (Math.floor(phase / step) % 4 === 0) fx.sound('splash', 0.38 * run);
        for (let i = 0; i < 6; i++) spray(fx, 0.62, true);
      }
      if (Math.random() < dt * run * 19) spray(fx, step * 2 + (phase % step), false);
      if (m.crop.visible && (dust -= dt * run) <= 0) { dust = 0.14; fx.puff(dustAt, '#fff1ce', 1, 0.022); }
    },
  };
}
