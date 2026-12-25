// pumpRig.js — ภาพเครื่องสูบน้ำมือโยกที่ฟาร์ม (โมเดล art.bl_farm.pump จาก tools/art/blender/farm_pump.py) : ท่อดูด ท่อจ่าย วาล์ว คันโยก · คันโยกขึ้นลง น้ำพุ่งตามจังหวะ
// ช่องตาม MACHINE.pump.needs = [pipe, pipe, valve, crank] · พิกัดโมเดล : หัวจ่ายชี้ -x · machines3d หมุนให้หัวจ่ายหันเข้าร่องน้ำ (scale 1)
// ค่าจุดหมุนด้านล่างเป็นเมตรตามสคริปต์ Blender (PIVOT WHEEL TIP) คูณ M ให้เป็นหน่วยเกม
import { Group } from 'three';
import { meshOf, partsOf } from './machineParts.js';

const M = 0.46;
const pt = (x, y, z) => ({ x: x * M, y: y * M, z: z * M });
const PIVOT = pt(0.16, 1.36, 0), WHEEL = pt(0.42, 0.52, 0), TIP = [-0.78 * M, 0.34 * M, 0];
const SLOTS = [[0.62, 0.3, 0], [-0.7, 0.76, 0], [0.42, 0.45, 0], [0.62, 1.38, 0]].map((p) => p.map((v) => v * M));
const WATER = ['#9fdcec', '#c8eef7', '#7cc4dc'];

export function pumpRig({ art, mat }) {
  const model = art.bl_farm.pump, root = new Group();
  /** ชิ้นจากโมเดล · pivot = จุดหมุนของชิ้น (ย้ายจุดกำเนิดของชิ้นไปที่นั่น) */
  const piece = (name, pivot) => {
    const m = meshOf(partsOf(model, [name], pivot ?? pt(0, 0, 0)), mat);
    if (pivot) m.position.set(pivot.x, pivot.y, pivot.z);
    root.add(m); return m;
  };
  piece('body');
  const lever = piece('lever', PIVOT), wheel = piece('valve', WHEEL), valve = piece('valve_body');
  const pipe = { intake: piece('intake'), intakeOld: piece('intake_old'), outlet: piece('outlet'), outletOld: piece('outlet_old') };
  let phase = 0, dripIn = 0, stroke = 0, spout = false;
  return {
    root, exhaust: [0, 1.42 * M, 0], slots: SLOTS,
    sync(s) {
      pipe.intake.visible = s.fit[0]; pipe.intakeOld.visible = !s.fit[0];
      pipe.outlet.visible = s.fit[1]; pipe.outletOld.visible = !s.fit[1]; spout = s.fit[1];
      valve.visible = wheel.visible = s.fit[2]; lever.visible = s.fit[3];
    },
    update(dt, t, run, fx) {
      phase += dt * run * 5.2;
      const s = Math.sin(phase), arm = Math.min(1, run * 2);
      lever.rotation.z = 0.3 * s * arm - 0.08 * (1 - arm);
      wheel.rotation.y = run * phase * 0.2;
      if (run > 0.2 && Math.cos(phase) < 0 !== stroke < 0) { stroke = Math.cos(phase); if (stroke < 0) fx.sound('chug', 0.8 * run); }
      const flow = run * Math.max(0, -Math.cos(phase)), tip = fx.world(TIP);
      for (dripIn -= dt * 70 * flow; dripIn < 0 && flow > 0; dripIn += 1) {
        fx.spawn({ x: tip.x + (Math.random() - 0.5) * 0.04, y: tip.y, z: tip.z + (Math.random() - 0.5) * 0.04, vx: (Math.random() - 0.5) * 0.2, vy: -0.4, vz: (Math.random() - 0.5) * 0.2, life: 0.4, size: 0.03, grav: 9, color: WATER[Math.floor(Math.random() * 3)] });
      }
      if (run < 0.05 && Math.random() < dt * 0.6 && spout) fx.spawn({ x: tip.x, y: tip.y, z: tip.z, vx: 0, vy: 0, vz: 0, life: 0.5, size: 0.02, grav: 8, color: WATER[0] });
    },
  };
}
