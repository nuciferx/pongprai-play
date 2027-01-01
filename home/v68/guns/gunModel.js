// gunModel.js — โมเดลอาวุธในมือ : โหลดเมื่อถือครั้งแรก ขยับลำเลื่อน ปั๊ม ซองกระสุน คันธนู สาย และลูกตาม gunMotion.js
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { AMMO, BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';
import { GUN_FILE } from './configGunFx.js';
import { ANCHOR, FEEL, SEAT, STRING, TRAVEL } from './configGunPose.js';

const UP = new Vector3(0, 1, 0), M = 1 / (0.01 * FEEL.world), mix = (a, b, k) => a + (b - a) * k, files = new Map();   // M = โมเดลเก็บเป็นหน่วยเกม แต่กรอบอาวุธเป็น ซม.
const load = (id) => { if (!files.has(id)) files.set(id, new GLTFLoader().loadAsync(GUN_FILE(id)).then((x) => x.scene)); return files.get(id); };

/** เส้นตรงระหว่างสองจุด (สายธนู เชือก) */
function createCord(parent, color, r) {
  const mesh = new Mesh(new CylinderGeometry(r, r, 1, 5), new MeshStandardMaterial({ color, roughness: 1 })), d = new Vector3();
  mesh.castShadow = true; parent.add(mesh);
  return (a, b, on = true) => { mesh.visible = on; if (!on) return; d.copy(b).sub(a); mesh.position.copy(a).addScaledVector(d, 0.5); mesh.scale.set(1, d.length(), 1); mesh.quaternion.setFromUnitVectors(UP, d.normalize()); };
}
/** สายสองข้างจากปลายคันมาที่จุดพาด */
function createString(root, id) {
  const S = STRING[id], cords = [0, 1].map(() => createCord(root, S.color, S.r)), tip = [new Vector3(), new Vector3()], nock = new Vector3();
  return (k, x) => {
    nock.set(x, S.y, 0);
    tip.forEach((t, i) => { t.set(...S.from.map((v, j) => mix(v, S.to[j], k))); if (i) t.setComponent(S.side, -t.getComponent(S.side)); cords[i](t, nock); });
  };
}
/** ตัวขยับของแต่ละชนิด : (n = โหนดตามชื่อ, root, hand(ข้าง) = จุดที่มืออยู่ในกรอบอาวุธ) → (f) */
const RIGS = {
  [PISTOL]: (n, root, hand) => (f) => {
    n.slide.position.x = -TRAVEL.slide * f.slide; n.mag.visible = f.mag.show;
    if (f.mag.hand) n.mag.position.copy(hand('l')).sub(new Vector3(...ANCHOR[PISTOL].base.p)); else n.mag.position.set(...TRAVEL.down).multiplyScalar(TRAVEL.drop * (f.mag.out ?? 0));
  },
  [SHOTGUN]: (n, root, hand) => (f) => { n.pump.position.x = -TRAVEL.pump * f.pump; n.case.visible = !!f.shell; if (f.shell) n.case.position.copy(hand('l')).add(new Vector3(1, 1.6, 0)); },
  [BOW](n, root, hand) {
    const cord = createString(root, BOW);
    return (f) => {
      const x = mix(...TRAVEL.draw, f.draw) + f.wave * 40; n.limbs.morphTargetInfluences[0] = Math.max(0, f.draw - f.wave); cord(f.draw, x);
      n.missile.visible = !!f.missile; if (f.missile === 'hand') n.missile.position.copy(hand('r')).add(new Vector3(-1, 1, 0)); else n.missile.position.set(x + SEAT[BOW][0], SEAT[BOW][1], 0);
    };
  },
  [CROSSBOW](n, root, hand) {
    const cord = createString(root, CROSSBOW), ropes = [0, 1].map(() => createCord(root, '#a98a58', 0.35)), a = new Vector3();
    return (f) => {
      const x = mix(...TRAVEL.cock, f.cock); n.limbs.morphTargetInfluences[0] = f.cock; cord(f.cock, x);
      ['r', 'l'].forEach((s, i) => ropes[i](a.set(x, 0.1, i ? -2 : 2), hand(s), !!f.rope));
      n.missile.visible = !!f.missile; if (f.missile === 'hand') n.missile.position.copy(hand('r')).add(new Vector3(-6, -2, 0)); else n.missile.position.set(x + SEAT[CROSSBOW][0], SEAT[CROSSBOW][1], 0);
    };
  },
};

/** mount = กรอบอาวุธของ gunPose.js · hand(ข้าง) → จุดมือในกรอบอาวุธ → { show(id), update(f), shaft(kind) } */
export function createGunModels(mount, hand) {
  const made = new Map(); let on = null;
  async function build(id) {
    const src = await load(id), root = new Group(), nodes = {};
    for (const o of [...src.children]) { const c = o.clone(); c.scale.setScalar(M); c.castShadow = true; c.frustumCulled = false; if (o.morphTargetInfluences) c.morphTargetInfluences = [0]; nodes[o.name] = c; root.add(c); }
    if (nodes.case) nodes.case.visible = false;
    root.visible = false; mount.add(root);
    return { root, nodes, move: RIGS[id](nodes, root, hand) };
  }
  return {
    show(id) {
      on = id;
      if (id && !made.has(id)) { made.set(id, null); build(id).then((m) => { made.set(id, m); m.root.visible = on === id; }).catch((e) => { made.delete(id); console.warn('โหลดอาวุธไม่ได้', id, e); }); }
      for (const [k, m] of made) if (m) m.root.visible = k === id;
    },
    update(f) { const m = made.get(on); if (m && f) m.move(f); },
    /** ปลอกหรือลูก ของอาวุธ id ไว้ทำสำเนาในโลก · ยังไม่โหลด = null */
    part: async (id, name) => { const o = (await load(id)).getObjectByName(name); return o && { geometry: o.geometry, material: o.material }; },
    ready: (id) => !!made.get(id),
  };
}
export const ownerOf = (kind) => Object.keys(AMMO).find((id) => AMMO[id] === kind);
export const FACE = new Quaternion().setFromAxisAngle(UP, -Math.PI / 2);
