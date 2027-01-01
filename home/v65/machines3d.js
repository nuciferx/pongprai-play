// machines3d.js — ตัวขับภาพเครื่องจักรทุกแผนที่ : วางเครื่อง อะไหล่ลอยเข้าช่อง ติดเครื่อง (สะอึก → ติด) เดินเครื่อง · อ่าน g.mach อย่างเดียว
// rig = factory({ art, mat }) → { root, slots: [[x,y,z]…] ตามช่อง needs, exhaust: [x,y,z] | null, sync(state), update(dt, t, run, fx) }
//   พิกัดใน rig เป็นของตัวเครื่อง : ฐานอยู่ y = 0 หน้าเครื่องหัน +z · state = g.mach[id] · run = 0 ดับ → 1 เดินเต็มที่
//   fx = { spawn(o), sparks(local, n), puff(local, color, n, size), world(local) → {x,y,z}, sound(id, loud) } (local = [x,y,z])
import { Group, Vector3 } from 'three';
import { WORK } from './config.js';
import { createPuffs, puff, sparks, token } from './machineParts.js';

const FLY = 0.55, JOLT = 0.45;
const smooth = (a, b, k) => a + (b - a) * k;

/** list = [{ id, rig, at: { x, y, z, yaw }, scale }] · hear() → จุดที่หูอยู่ (ตัวเรา) */
export function createMachines(v, g, art, list, sound, hear) {
  const fx = createPuffs(v.scene), flights = [], all = {};
  for (const m of list) {
    const rig = m.rig({ art, mat: v.solid }), hold = new Group();
    hold.position.set(m.at.x, m.at.y, m.at.z); hold.rotation.y = m.at.yaw ?? 0; hold.scale.setScalar(m.scale ?? 1); hold.add(rig.root); v.scene.add(hold);
    hold.updateMatrixWorld(true); rig.sync(g.mach[m.id]);
    all[m.id] = { ...m, rig, hold, run: g.mach[m.id].on ? 1 : 0, boot: 0, bootLen: 1, jolt: 0, puffIn: 0 };
  }
  const local = (M, p) => M.hold.localToWorld(new Vector3(...p));
  /** ชุด fx ที่แปลงพิกัดของเครื่อง M เป็นพิกัดโลก */
  const fxOf = (M) => ({
    spawn: fx.spawn,
    world: (p) => local(M, p),
    sparks: (p, n, color) => sparks(fx, local(M, p), n, color),
    puff: (p, color, n, size) => puff(fx, local(M, p), color, n, size),
    sound: (id, loud = 1) => { const h = hear(), w = local(M, [0, 0, 0]), near = 1 - Math.hypot(h.x - w.x, h.z - w.z) / 9; if (near > 0) sound.play(id, loud * near * near); },
  });

  /** อะไหล่ลอยจากมือเข้าช่อง แล้วล็อกเข้าที่ */
  function fit(id, slot, part, from) {
    const M = all[id]; if (!M) return;
    const mesh = token(part, v.solid), a = new Vector3(from.x, from.y + 0.95, from.z), b = local(M, M.rig.slots[slot] ?? [0, 0.8, 0]);
    mesh.position.copy(a); v.scene.add(mesh); flights.push({ M, mesh, a, b, t: 0 });
  }
  function land(f) {
    v.scene.remove(f.mesh); f.mesh.geometry.dispose();
    sparks(fx, f.b, 16); f.M.jolt = JOLT; sound.play('clank'); f.M.rig.sync(g.mach[f.M.id]);
  }
  function flyAll(dt) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], k = Math.min(1, (f.t += dt) / FLY), e = k * k * (3 - 2 * k);
      f.mesh.position.lerpVectors(f.a, f.b, e); f.mesh.position.y += Math.sin(Math.PI * k) * 0.6; f.mesh.rotation.set(k * 7, k * 5, 0);
      if (k >= 1) { land(f); flights.splice(i, 1); }
    }
  }
  /** ติดเครื่อง : ครั้งแรกสะอึกนาน ครั้งต่อไปสั้น */
  function start(id, first) { const M = all[id]; if (!M) return; M.bootLen = M.boot = first ? WORK.boot : WORK.quick; M.rig.sync(g.mach[id]); }
  /** ตรวจเครื่อง : ฝุ่นฟุ้ง เครื่องสะดุ้งเบา ๆ */
  function peek(id) { const M = all[id]; if (!M) return; puff(fx, local(M, [0, 0.6, 0.3]), '#a89a84', 5, 0.08); M.jolt = 0.25; }

  /** ความแรงของเครื่องตอนนี้ : ช่วงติดเครื่องสะอึกเป็นจังหวะ แล้วค่อยเร่ง */
  function power(M, dt, t) {
    const on = g.mach[M.id].on;
    if (M.boot <= 0) return on ? 1 : 0;
    M.boot = Math.max(0, M.boot - dt);
    const k = 1 - M.boot / M.bootLen, cough = k < 0.55;
    if (cough && M.rig.exhaust && (M.puffIn -= dt) < 0) { M.puffIn = 0.18 + Math.random() * 0.12; puff(fx, local(M, M.rig.exhaust), '#4e4a45', 3, 0.07); sound.play('sputter', 0.7); }
    if (M.boot === 0) sound.play('build');
    return cough ? 0.3 * Math.abs(Math.sin(t * 17)) : Math.min(1, (k - 0.55) * 2.6);
  }
  function update(dt, t) {
    flyAll(dt);
    for (const M of Object.values(all)) {
      const want = power(M, dt, t), shake = M.boot > 0 && 1 - M.boot / M.bootLen < 0.6 ? 0.025 : 0;
      M.run = M.boot > 0 ? want : smooth(M.run, want, 1 - Math.exp(-dt * (want > M.run ? 2 : 1.1)));
      M.jolt = Math.max(0, M.jolt - dt);
      const j = Math.sin(M.jolt * 40) * M.jolt * 0.08;
      M.rig.root.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.5, 0); M.rig.root.scale.set(1 - j * 0.5, 1 + j, 1 - j * 0.5);
      M.rig.update(dt, t, M.run, fxOf(M));
    }
    fx.update(dt);
  }
  return { fit, start, peek, update, sync: () => Object.values(all).forEach((M) => M.rig.sync(g.mach[M.id])), at: (id) => all[id] && local(all[id], [0, 0, 0]) };
}
