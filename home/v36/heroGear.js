// heroGear.js — ของติดตัวตัวเรา (ชั้นแสดงผล) : โหลด gear/hero_gear.glb ครั้งเดียว โคลนให้ rig แต่ละชุด ผูกเข้ากระดูกโดยคงตำแหน่งท่ายืนพัก
// ไม่มีไฟล์/โหลดไม่ได้ = เตือนครั้งเดียว เกมเล่นต่อโดยไม่มีของติดตัว · โหลดช้ากว่าตัวละครได้ (มาถึงแล้วค่อยโผล่)
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { GEAR, GEAR_OUTFIT } from './configGear.js';
import { approach, loadView, piecesFor, restInverseOf, worn } from './gearLogic.js';
import { addGhostStatic } from './heroGhost.js';

const sources = new Map();          // ไฟล์ → Promise<Group | null> (โหลดไฟล์ละครั้งเดียว)

function loadGear(skin) {
  const file = GEAR.fit[skin.source?.glb] ?? GEAR.file;
  if (!sources.has(file)) sources.set(file, new GLTFLoader().loadAsync(new URL(file, import.meta.url).href).then((g) => g.scene, (e) => { console.warn(GEAR.warn, file, e?.message ?? e); return null; }));
  return sources.get(file);
}

/** ผูกของเข้า rig หนึ่งชุด · คืน { setLoad(level), update(dt) } (ใช้ได้ทันที แม้ของยังโหลดไม่เสร็จ) */
export function attachGear(rig, outfit, { ghost = false } = {}) {
  const state = { target: 0, shown: 0, snap: true, ready: false, pieces: {}, pivot: null, off: {} };
  const entry = { rig, outfit, ghost, state };
  loadGear(rig.skin).then((scene) => { if (scene) build(entry, scene); });
  return {
    setLoad(level) { state.target = level; },
    /** ชิ้นที่ผู้เล่นถอดไว้ : off = { ชิ้น: true } */
    setWorn(off) { state.off = off ?? {}; if (state.ready) applyWorn(state); },
    update(dt) {
      if (!state.ready) return;
      state.shown = state.snap ? state.target : approach(state.shown, state.target, dt, GEAR.load.rate);
      state.snap = false;
      applyLoad(state);
    },
  };
}

function build(entry, scene) {
  const { rig, state } = entry, slots = new Map(), inv = new Matrix4();
  const mine = piecesFor(entry.outfit, GEAR.slot, GEAR_OUTFIT);
  for (const piece of mine) {
    const src = scene.getObjectByName(piece), bone = rig.bones.find((b) => b.name === GEAR.slot[piece]), m = restInverseOf(rig.skin.bones, GEAR.slot[piece]);
    if (!src || !bone || !m) continue;
    if (!slots.has(bone)) { const g = new Group(); g.matrixAutoUpdate = false; g.matrix.copy(inv.fromArray(m)); g.name = `gear_${bone.name}`; bone.add(g); slots.set(bone, g); }
    const node = src.clone(true);
    node.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    if (piece === GEAR.loadPiece) state.pivot = pivotOf(node);
    slots.get(bone).add(node);          // ต้องมีพ่อแม่ก่อนทำเงา : ชิ้นที่มีวัสดุเดียวเป็น mesh เองทั้งโหนด
    if (entry.ghost) ghostAll(node);
    state.pieces[piece] = node;
  }
  state.ready = true;
  applyWorn(state);
}

function ghostAll(node) {
  const meshes = []; node.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) addGhostStatic(m);
}

/** ถอด/ใส่ทีละชิ้น (ของที่เกาะเป้หายไปพร้อมเป้) แล้วค่อยคิดเป้พอง */
function applyWorn(state) {
  for (const [piece, node] of Object.entries(state.pieces)) node.visible = worn(piece, state.off);
  applyLoad(state);
}

/** เป้พอง : ขนาดโตจากกลางชิ้น (กึ่งกลางกรอบของมัน) ไม่ใช่จากจุดกำเนิดโลก */
function applyLoad(state) {
  const node = state.pieces[GEAR.loadPiece];
  if (!node) return;
  const { visible, scale } = loadView(state.shown);
  node.visible = visible && worn(GEAR.loadPiece, state.off);
  if (!node.visible) return;
  node.scale.setScalar(scale);
  node.position.copy(state.pivot).multiplyScalar(1 - scale);
}

function pivotOf(node) {
  node.updateMatrixWorld(true);   // ยังไม่มีพ่อแม่ : matrixWorld = ในพื้นที่ตัวละครท่าพัก
  const box = new Box3().setFromObject(node);
  return box.isEmpty() ? new Vector3() : box.getCenter(new Vector3());
}
