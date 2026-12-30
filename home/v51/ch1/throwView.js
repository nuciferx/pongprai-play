// throwView.js — ภาพปาหิน : หินในมือ หินที่บินกับรอยเส้นโค้ง หินบนพื้นที่เก็บคืนได้ วงระยะและวงที่หินอาจตก · วาดตาม R.arm กับ R.stone ไม่แก้สถานะเกม
import { DodecahedronGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, SphereGeometry } from 'three';
import { HELD } from '../configGrip.js';
import { SPEAR } from '../configHuntPlay.js';
import { WILD } from '../configHunting.js';
import { createAimRing } from '../huntingAimView.js';
import { THROW_ID, THROW_VIEW as VIEW } from './configThrow.js';
import { thrownOn } from './throwRules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** หินบนพื้น : สร้างใหม่เมื่อรายการเปลี่ยน · มีประกายเล็ก ๆ เหนือก้อนเมื่ออยู่ใกล้ (หาเจอในหญ้า) */
function createGround(m, geo, mat) {
  const root = new Group(), spark = new OctahedronGeometry(VIEW.sparkSize, 0), glow = new MeshBasicMaterial({ color: VIEW.spark });
  let shown = null;
  m.v.scene.add(root);
  function rebuild(list) {
    root.clear();
    for (const p of list) {
      const node = new Group(), stone = new Mesh(geo, mat), tip = new Mesh(spark, glow);
      node.position.set(p.x, m.foot(p.x, p.z), p.z); node.userData = p;
      stone.scale.set(1, 0.72, 0.9).multiplyScalar(VIEW.ground / VIEW.size); stone.position.y = VIEW.ground * 0.5; stone.rotation.y = p.id * 2.1; stone.castShadow = true;
      tip.position.y = VIEW.sparkUp; node.add(stone, tip); root.add(node);
    }
  }
  return (t) => {
    const list = thrownOn(m.g.sites[m.S.id]), key = list.map((p) => p.id).join();
    if (key !== shown) { shown = key; rebuild(list); }
    for (const node of root.children) {
      const tip = node.children[1], near = dist(node.userData, m.hero.at) <= VIEW.sparkRange;
      tip.visible = near; tip.rotation.y = t * 2.4; tip.scale.setScalar(0.8 + 0.3 * Math.sin(t * 3 + node.userData.id));
    }
  };
}
/** รอยเส้นโค้ง : จุดเล็ก ๆ ทิ้งไว้ตามทางที่หินผ่าน แล้วจางหลังหินตก */
function createTrail(scene) {
  const T = VIEW.trail, mat = new MeshBasicMaterial({ color: T.color, transparent: true, depthWrite: false }), dot = new SphereGeometry(T.size, 6, 5);
  const dots = Array.from({ length: T.n }, () => { const d = new Mesh(dot, mat); d.visible = false; scene.add(d); return d; });
  let used = 0, left = 0;
  return {
    add(p) { const i = Math.min(T.n - 1, used++); dots[i].position.copy(p); dots[i].visible = true; left = T.fade; mat.opacity = 0.9; },
    clear() { used = 0; for (const d of dots) d.visible = false; },
    fade(dt) { if (left <= 0) return; left -= dt; mat.opacity = 0.9 * Math.max(0, left / T.fade); if (left <= 0) this.clear(); },
  };
}

export function createThrowView(m) {
  const { v, S, hero, rules: R, sound } = m, geo = new DodecahedronGeometry(VIEW.size, 0), mat = new MeshStandardMaterial({ color: VIEW.color, roughness: 0.95, flatShading: true });
  const held = new Mesh(geo, mat), stone = new Mesh(geo, mat), ground = createGround(m, geo, mat), trail = createTrail(v.scene), reach = createAimRing(v, S), area = createAimRing(v, S);
  held.position.fromArray(VIEW.hold); held.userData.held = HELD.stone; held.castShadow = stone.castShadow = true; stone.visible = held.visible = false; v.scene.add(stone);
  let from = null, step = -1;

  function hold(state) {
    held.visible = R.weapon === THROW_ID && (state === 'ready' || state === 'draw') && !hero.busy && !hero.sit && !R.handsBusy?.();
    if (held.visible) { if (held.parent !== hero.spearGrip) hero.spearGrip.add(held); from = held.getWorldPosition(stone.position).clone(); }
  }
  /** ต้นทางเลื่อนจากมือจริงเข้าหาเส้นทางของกติกา · ปลายทางตรงกับจุดตก */
  function fly(s, dt) {
    const u = 1 - dist(s.at, s.land) / Math.max(1e-6, dist(from ?? s.at, s.land)), left = Math.max(0, 1 - u) ** 2;
    stone.position.set(s.at.x, s.at.y, s.at.z);
    if (from) stone.position.y += (from.y - (S.footY(from.x, from.z) + SPEAR.hand)) * left;
    stone.rotation.x += VIEW.spin * dt; stone.rotation.z += VIEW.spin * 0.6 * dt;
    const k = Math.floor(Math.max(0, u) * VIEW.trail.n);
    if (k > step) { step = k; trail.add(stone.position); }
  }
  function rings(s) {
    const on = R.weapon === THROW_ID && s.state === 'draw' && !!s.land && !s.cancel;
    if (on) area.show(s.land, s.spread); else area.hide();
    if (on && s.aiming) reach.show(hero.at, s.range); else reach.hide();
  }
  function event(e) {
    if (e.type === 'throw' && e.weapon === THROW_ID) { trail.clear(); step = -1; }
    if (e.type !== 'stone-land') return;
    v.burst({ x: e.x, y: S.footY(e.x, e.z), z: e.z }, e.hit ? WILD.puff : WILD.soil, e.hit ? VIEW.puff.hit : VIEW.puff.miss);
    sound.play(e.hit ? 'find' : 'soil');
  }
  return {
    event,
    update(dt, t) {
      const s = R.stone;
      hold(s.state); rings(s); ground(t); trail.fade(dt);
      stone.visible = s.state === 'flight';
      if (stone.visible) fly(s, dt);
    },
  };
}
