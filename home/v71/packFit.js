// packFit.js — ที่นั่งของเป้บนหลัง + สายบ่า (ชั้นแสดงผล) : ทุกเฟรมวัดหลังตามท่าจริงแล้ววางเป้ให้ทาบ (backFit.js) · สายสร้างใหม่เมื่อเปลี่ยนเสื้อ (strapFit.js)
import { BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { BACK_FIT, NOT_TORSO, PACK_BACK, PACK_SEAT, STRAP_PATH, STRAP_WEB } from './configPackFit.js';
import { cast, shellOf, topFour } from './bodyShell.js';
import { seatPose } from './backFit.js';
import { buildStraps } from './strapFit.js';
import { restInverseOf } from './gearLogic.js';
import { addGhost } from './heroGhost.js';

const HOLD = 'Spine2', scaled = (o, k, keep = []) => Object.fromEntries(Object.entries(o).map(([id, v]) => [id, typeof v === 'number' && !keep.includes(id) ? v * k : v]));
const rgb = (pair) => pair.map((h) => new Color(h).toArray());

/** → { seat (โหนดให้ของเกาะ พิกัด = ตัวละครท่ายืนพัก), setPack(row), show(on), update() } · row = แถวใน PACKS : strap = คู่สีสาย (ไม่มี = เป้ไม่ปรับตามหลัง) */
export function createPackFit(rig, ghost) {
  const k = rig.skin.world, home = new Matrix4().fromArray(restInverseOf(rig.skin.bones, HOLD));
  const seat = new Group(), straps = new Group(), S = { row: null, on: true, geometry: null, shell: null, points: null, body: null };
  seat.name = PACK_SEAT; seat.matrixAutoUpdate = false; seat.matrix.copy(home); straps.name = 'pack_straps';
  rig.bones.find((b) => b.name === HOLD).add(seat); rig.root.add(straps);
  const pose = backPose(rig, home), plane = scaled(PACK_BACK, k, ['tilt']), fit = scaled(BACK_FIT, k, ['lean']), shift = new Matrix4();

  /** เสื้อเปลี่ยน = ผิวเปลี่ยน : หาจุดบนหลังและวางสายใหม่ */
  function measure() {
    const g = S.geometry = rig.mesh.geometry, a = g.attributes;
    S.body = { pos: a.position.array, idx: a.skinIndex.array, w: a.skinWeight.array };
    S.shell = shellOf(S.body, (i) => NOT_TORSO.test(rig.bones[i].name));
    S.points = BACK_FIT.rows.map((y) => BACK_FIT.cols.map((x) => backPoint(S, x * k, y * k, k)).filter(Boolean));
    pose.use(S.points);
    lace();
  }
  function lace() {
    clearStraps(straps);
    const made = buildStraps(S.shell, S.body, { k, pack: rig.bones.length, colors: { pad: rgb(S.row.strap), web: rgb(STRAP_WEB) } });
    if (made) straps.add(...strapMesh(made, rig, seat, ghost));
  }
  return {
    seat,
    setPack(row) { S.row = row?.strap ? row : null; S.geometry = null; if (!S.row) { clearStraps(straps); seat.matrix.copy(home); } },
    show(on) { S.on = on; straps.visible = on; },
    update() {
      if (!S.row || !S.on) return;
      if (S.geometry !== rig.mesh.geometry) measure();
      const { pitch, y, z } = seatPose(pose.now(), plane, fit);
      seat.matrix.multiplyMatrices(home, shift.makeRotationX(pitch).setPosition(0, y, z));
    },
  };
}

/** จุดบนผิวหลังตรง (x, y) ในท่ายืนพัก + กระดูกที่พามันไป */
function backPoint({ shell, body }, x, y, k) {
  const hit = cast(shell, body, [x, y, -STRAP_PATH.reach * k], [0, 0, 1], STRAP_PATH.reach * k);
  return hit && { at: new Vector3(...hit.p), ...topFour(hit.w) };
}

/** ตำแหน่งจุดบนหลังในท่าปัจจุบัน มองจากกระดูกที่เป้เกาะ (ท่ายืนพัก = ค่าเดิม) · คิดจากค่าหมุนของกระดูกตรง ๆ ไม่ต้องรอ matrixWorld */
function backPose(rig, home) {
  const { bones } = rig, inverses = rig.mesh.skeleton.boneInverses, world = new Map(), skinned = new Map(), base = new Matrix4(), v = new Vector3(), sum = new Vector3();
  const hold = bones.find((b) => b.name === HOLD);
  let rows = [], need = [];
  function worldOf(bone) {
    if (!bone.isBone) return null;
    if (!world.has(bone)) world.set(bone, { m: new Matrix4(), frame: -1 });
    const w = world.get(bone);
    if (w.frame === frame) return w.m;
    const up = worldOf(bone.parent); bone.updateMatrix(); w.frame = frame;
    return up ? w.m.multiplyMatrices(up, bone.matrix) : w.m.copy(bone.matrix);
  }
  let frame = 0;
  return {
    use(points) { rows = points; need = [...new Set(points.flat().flatMap((p) => p.idx.filter((_, i) => p.w[i] > 0)))]; for (const i of need) if (!skinned.has(i)) skinned.set(i, new Matrix4()); },
    now() {
      frame++;
      base.copy(worldOf(hold)).multiply(home).invert();
      for (const i of need) skinned.get(i).multiplyMatrices(base, worldOf(bones[i])).multiply(inverses[i]);
      return rows.map((row) => row.map((p) => { sum.set(0, 0, 0); p.idx.forEach((b, i) => { if (p.w[i] > 0) sum.addScaledVector(v.copy(p.at).applyMatrix4(skinned.get(b)), p.w[i]); }); return sum.toArray(); }));
    },
  };
}

/** ผิวสายผูกกระดูกตัวเรา + ที่นั่งเป้เป็นกระดูกท้ายสุด */
function strapMesh({ pos, idx, w, col }, rig, seat, ghost) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
  g.computeVertexNormals();
  const mesh = new SkinnedMesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  mesh.bind(new Skeleton([...rig.bones, seat], [...rig.mesh.skeleton.boneInverses, new Matrix4()]), new Matrix4());
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'pack_strap';
  if (!ghost) return [mesh];
  const box = new Group(); box.add(mesh);
  addGhost(mesh);
  return [box];
}
function clearStraps(group) {
  group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); o.skeleton.dispose(); } });
  group.clear();
}
