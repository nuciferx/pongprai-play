// tapMove.js — แตะหรือคลิกบนพื้นเพื่อเดินไป · แตะของที่ใช้ได้ = เดินไปแล้วลงมือเอง · ใช้ร่วมกับจอยและคีย์บอร์ด
import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';

const PICK = 0.7;      // แตะห่างขอบของได้เท่านี้ยังนับว่าแตะของ
const ARRIVE = 0.22;   // ถึงจุดบนพื้นเมื่อใกล้กว่านี้
const STUCK = 0.6;     // เดินไม่คืบนานเท่านี้ (วินาที) ให้เลิก
const CLOSE = 0.5;    // เดินเข้าใกล้ขอบของเท่านี้ก่อนลงมือ (ถ้าไม่ติดอะไร)
const SLOW = 0.4;      // ความเร็วขั้นต่ำที่นับว่ายังคืบ (ช่อง/วินาที)
const RING = { thing: '#FFC94A', ground: '#F8F0DC' };

/** marks() = false : ไม่วาดวงที่จุดแตะ (บทที่ 1) · height(x,z) = ความสูงพื้น · things() = ของทั้งหมด [{x,z,r}] · offerOf(thing, from, yaw) = ข้อเสนอของของชิ้นนั้นเมื่อยืนที่ from (null = ยังเอื้อมไม่ถึงหรือใช้ไม่ได้) */
export function createTapMove(v, height, things, offerOf, marks = () => true) {
  const ring = new Mesh(new RingGeometry(0.26, 0.36, 28), new MeshBasicMaterial({ transparent: true, depthTest: false }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 9; ring.visible = false; v.scene.add(ring);
  let goal = null, stuck = 0, far = 0, age = 0;
  const clear = () => { goal = null; ring.visible = false; };
  /** จุดบนพื้นใต้ตำแหน่งจอ (ไล่หาความสูงพื้น 4 รอบ) */
  function ground(sx, sy) {
    const rect = v.renderer.domElement.getBoundingClientRect();
    const from = v.camera.position, dir = new Vector3((sx - rect.left) / rect.width * 2 - 1, 1 - (sy - rect.top) / rect.height * 2, 0.5).unproject(v.camera).sub(from).normalize();
    if (dir.y > -0.05) return null;
    let y = height(v.cam.at.x, v.cam.at.z), p = null;
    for (let k = 0; k < 4; k++) { const t = (y - from.y) / dir.y; p = { x: from.x + dir.x * t, z: from.z + dir.z * t }; y = height(p.x, p.z); }
    return p;
  }
  /** ของที่ใช้ได้และใกล้จุดแตะที่สุด */
  function pick(p) {
    let best = null, near = PICK;
    for (const t of things()) { const d = Math.hypot(t.x - p.x, t.z - p.z) - t.r; if (d < near && offerOf(t, t, 0)) { near = d; best = t; } }
    return best;
  }
  function mark(at, thing) {
    if (!marks()) return;
    ring.material.color.set(thing ? RING.thing : RING.ground); ring.scale.setScalar(thing ? Math.max(1, thing.r * 2.2) : 1);
    ring.position.set(at.x, height(at.x, at.z) + 0.06, at.z); ring.visible = true; age = 0;
  }
  function go(at, thing) { goal = { x: at.x, z: at.z, thing }; stuck = 0; far = Infinity; mark(at, thing); }
  return {
    clear, ground, go, going: () => !!goal,
    /** ของชิ้นนี้ใช้ได้ไหมถ้าเดินไปถึง */
    can: (t) => !!offerOf(t, t, 0),
    /** แตะที่จุดบนจอ */
    tap(sx, sy) { const p = ground(sx, sy); if (!p) return; const thing = pick(p); go(thing ?? p, thing); },
    /** เมาส์ชี้อยู่บนของที่ใช้ได้ไหม */
    over(sx, sy) { const p = ground(sx, sy); return !!(p && pick(p)); },
    /** ทิศเดินของเฟรมนี้ : มือบังคับเองชนะเสมอ */
    steer(manual, hero, dt) {
      if (!goal) return manual;
      if (manual.x || manual.z || hero.busy) { clear(); return manual; }
      const dx = goal.x - hero.at.x, dz = goal.z - hero.at.z, d = Math.hypot(dx, dz);
      stuck = far - d < SLOW * dt ? stuck + dt : 0; far = d;
      if (stuck > STUCK && goal.thing) { goal.blocked = true; return manual; }
      if (d < ARRIVE || stuck > STUCK) { clear(); return manual; }
      age += dt; ring.material.opacity = 0.55 + Math.sin(age * 7) * 0.3;
      return { x: dx / d, z: dz / d };
    },
    /** เข้าใกล้ของที่แตะไว้แล้ว (หรือเดินต่อไม่ได้แต่เอื้อมถึง) → ลงมือ */
    reach(hero, press) {
      const t = goal?.thing; if (!t || hero.busy) return;
      const near = goal.blocked || Math.hypot(t.x - hero.at.x, t.z - hero.at.z) - t.r < CLOSE, o = near && offerOf(t, hero.at, hero.yaw);
      if (o) { clear(); press(o); } else if (goal.blocked) clear();
    },
  };
}
