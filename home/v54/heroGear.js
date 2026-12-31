// heroGear.js — ของติดตัวตัวเรา (ชั้นแสดงผล) : โหลดโมเดลไฟล์ละครั้งเดียว โคลนให้ rig แต่ละชุด ผูกเข้ากระดูกโดยคงตำแหน่งท่ายืนพัก
// ไม่มีไฟล์/โหลดไม่ได้ = เตือนครั้งเดียว เกมเล่นต่อโดยไม่มีของติดตัว · โหลดช้ากว่าตัวละครได้ (มาถึงแล้วค่อยโผล่)
import { HANG_NODE } from './ch1/configHang.js';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { GEAR, GEAR_OUTFIT, PACK, PACKS } from './configGear.js';
import { approach, loadView, piecesFor, restInverseOf, worn } from './gearLogic.js';
import { frameShift } from './heroFrame.js';
import { addGhostStatic } from './heroGhost.js';
import { createPackFit } from './packFit.js';

const sources = new Map();          // ไฟล์ → Promise<Group | null> (โหลดไฟล์ละครั้งเดียว)

const fileOf = (skin) => GEAR.fit[skin.source?.glb] ?? GEAR.file;
/** โมเดลของใบนี้ · ตัวละครที่ใช้ของชุดเดิม (GEAR.fit) สะพายได้แต่ใบในไฟล์ของมัน */
const packFile = (skin, id) => (GEAR.fit[skin.source?.glb] ? null : PACKS[id]?.file) ?? fileOf(skin);
function load(file) {
  if (!sources.has(file)) sources.set(file, new GLTFLoader().loadAsync(new URL(file, import.meta.url).href).then((g) => g.scene, (e) => { console.warn(GEAR.warn, file, e?.message ?? e); return null; }));
  return sources.get(file);
}

/** ผูกของเข้า rig หนึ่งชุด · คืน { setLoad(level), update(dt) } (ใช้ได้ทันที แม้ของยังโหลดไม่เสร็จ) */
export function attachGear(rig, outfit, { ghost = false } = {}) {
  const state = { pack: PACK.frame, fitted: null, target: 0, shown: 0, snap: true, ready: false, pieces: {}, pivot: null, off: {}, hung: [] };
  const entry = { rig, outfit, ghost, state, fit: createPackFit(rig, ghost) };
  load(fileOf(rig.skin)).then((scene) => { if (scene) build(entry, scene); });
  return {
    setLoad(level) { state.target = level; },
    /** ชิ้นที่ผู้เล่นถอดไว้ : off = { ชิ้น: true } */
    setWorn(off) { state.off = off ?? {}; state.hat = !!off && worn(GEAR.overHat.hat, off); if (state.ready) applyWorn(entry); },
    /** เปลี่ยนใบที่สะพาย (คีย์ใน PACKS) */
    setPack(id) { state.pack = id ?? PACK.frame; if (state.ready) fitPack(entry); },
    /** ของที่มัดกับเป้ : ชื่อโหนดลูกของ pack ที่ต้องเห็น (ch1/hangRules.js) */
    setHang(names) { if (names.join() === state.hung.join()) return; state.hung = names; applyHang(state); },
    update(dt) {
      if (!state.ready) return;
      state.shown = state.snap ? state.target : approach(state.shown, state.target, dt, GEAR.load.rate);
      state.snap = false;
      applyLoad(state); entry.fit.update();
    },
  };
}

function build(entry, scene) {
  entry.slots = new Map();
  hang(entry, scene, (piece) => !GEAR.packPieces.includes(piece));
  entry.state.ready = true;
  fitPack(entry);
}

/** ใส่ชิ้นของใบที่เลือกแทนใบเก่า (ใบเก่าอยู่จนใบใหม่โหลดเสร็จ) */
async function fitPack(entry) {
  const { rig, state } = entry, want = state.pack, scene = state.fitted === want ? null : await load(packFile(rig.skin, want));
  if (scene && state.pack === want && state.fitted !== want) {
    for (const piece of GEAR.packPieces) { state.pieces[piece]?.removeFromParent(); delete state.pieces[piece]; }
    state.fitted = want;
    hang(entry, scene, (piece) => GEAR.packPieces.includes(piece)); entry.fit.setPack(PACKS[want]);
  }
  applyWorn(entry);
}

/** โคลนชิ้นจากโมเดลไปผูกกับกระดูก เฉพาะชิ้นที่ pick เลือก */
function hang(entry, scene, pick) {
  const { rig, state, slots } = entry, inv = new Matrix4();
  for (const piece of piecesFor(entry.outfit, GEAR.slot, GEAR_OUTFIT).filter(pick)) {
    const src = scene.getObjectByName(piece), onPack = GEAR.packPieces.includes(piece), bone = rig.bones.find((b) => b.name === GEAR.slot[piece]), m = restInverseOf(rig.skin.bones, GEAR.slot[piece]);
    if (!src || !bone || !m) continue;
    if (!onPack && !slots.has(bone)) { const g = new Group(); g.matrixAutoUpdate = false; g.matrix.copy(inv.fromArray(m)); g.name = `gear_${bone.name}`; bone.add(g); slots.set(bone, g); }
    const body = src.clone(true), node = new Group().add(body);          // หุ้มกลุ่มไว้ เงาของชิ้นจึงซ่อนไปพร้อมชิ้น
    if (rig.skin.frame) bendToFrame(body, src, rig.skin.frame);
    node.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    if (piece === GEAR.loadPiece) state.pivot = pivotOf(node);
    (onPack ? entry.fit.seat : slots.get(bone)).add(node);          // ต้องมีพ่อแม่ก่อนทำเงา : ชิ้นที่มีวัสดุเดียวเป็น mesh เองทั้งโหนด
    if (entry.ghost) ghostAll(node);
    state.pieces[piece] = node;
  }
}

/** สายและของที่พาดไหล่ขยับตามหุ่น (จุดอยู่ในพื้นที่ตัวละครท่าพัก) */
function bendToFrame(node, src, frame) {
  src.updateWorldMatrix(true, true);
  const from = [], v = new Vector3(), back = new Matrix4(); src.traverse((o) => from.push(o));
  let i = 0;
  node.traverse((o) => {
    const world = from[i++].matrixWorld;
    if (!o.isMesh) return;
    o.geometry = o.geometry.clone(); back.copy(world).invert();
    const pos = o.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(world); const [dy, dz] = frameShift(v.x, v.y, v.z, frame); v.y += dy; v.z += dz; v.applyMatrix4(back); pos.setXYZ(k, v.x, v.y, v.z); }
    o.geometry.computeBoundingSphere();
  });
}

function ghostAll(node) {
  const meshes = []; node.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) addGhostStatic(m);
}

/** ถอด/ใส่ทีละชิ้น (ของที่เกาะเป้หายไปพร้อมเป้) แล้วค่อยคิดเป้พอง */
function applyWorn({ state, fit }) {
  for (const [piece, node] of Object.entries(state.pieces)) node.visible = worn(piece, state.off);
  fit.show(worn('pack', state.off));
  fitOverHat(state);
  applyHang(state);
  applyLoad(state);
}

/** เห็นเฉพาะของที่มัดอยู่จริง (ใบที่ไม่มีสายมัดไม่มีโหนดพวกนี้) */
function applyHang({ pieces, hung }) {
  pieces.pack?.traverse((o) => { if (o.name.startsWith(HANG_NODE.prefix) && !o.isMesh) o.visible = hung.includes(o.name); });
}

/** แว่นอยู่นอกหมวก ไม่จมในผ้า */
function fitOverHat({ pieces, hat }) {
  const { piece, at, scale, lift } = GEAR.overHat, node = pieces[piece];
  if (!node) return;
  const k = hat ? scale : [1, 1, 1];
  node.scale.set(...k); node.position.set(...at.map((c, i) => c * (1 - k[i]))); if (hat) node.position.y += lift;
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
