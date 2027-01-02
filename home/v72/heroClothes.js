// heroClothes.js — ใส่/ถอดเสื้อผ้าบนตัวเรา (ชั้นแสดงผล) : โหลดชิ้นครั้งเดียว ประกอบเป็นผิวเดียว แล้วเปลี่ยนผิวของ rig ทันที
// ชุดเริ่มเกมโหลดพร้อมกัน · ชิ้นที่ค้นเจอโหลดตอนใส่ครั้งแรก
// โหลดไม่เสร็จหรือไม่ได้ = ใช้ผิวเดิมทั้งตัวไปก่อน เกมเล่นต่อได้
import { CLOTHES, CLOTHES_IDS, CLOTHES_SKIN, CLOTHES_START, CLOTHES_WARN, BODY_FILES, clothesFile } from './configClothes.js';
import { assemble } from './clothesParts.js';
import { skinGeometry } from './heroSkin.js';

let ready = null;
const fetchPiece = async (name) => {
  const r = await fetch(new URL(clothesFile(name), import.meta.url));
  if (!r.ok) throw new Error(name);
  return r.json();
};
/** → Promise<{ ชื่อ: ชิ้น } | null> */
export function loadClothes() {
  ready ??= Promise.all([...BODY_FILES, ...CLOTHES_START].map(fetchPiece)).then((all) => Object.fromEntries(all.map((p) => [p.piece, p])), (e) => { console.warn(CLOTHES_WARN, e?.message ?? e); return null; });
  return ready;
}

const extra = {};
/** ชิ้นที่ค้นเจอ → เติมลง pieces (ตารางเดียวกันทุก rig) · โหลดไม่ได้ = false วาดโดยไม่มีชิ้นนั้น */
const loadExtra = (id, pieces) => (extra[id] ??= fetchPiece(id).catch((e) => { console.warn(CLOTHES_WARN, e?.message ?? e); return false; }).then((p) => { pieces[id] = p; }));
const START_OFF = Object.freeze(Object.fromEntries(CLOTHES_IDS.filter((id) => CLOTHES[id].found).map((id) => [id, true])));

/** ผูกกับ rig หนึ่งตัว → { set(off) } · off = { ชิ้น: true } ที่ถอดไว้ · rig.ghost (ถ้ามี) เปลี่ยนตาม */
export function attachClothes(rig) {
  const fits = rig.skin.source?.glb === CLOTHES_SKIN;
  let pieces = null, off = START_OFF, shown = null;
  function draw() {
    if (!pieces) return;
    const want = CLOTHES_IDS.filter((id) => !off[id]), late = want.filter((id) => pieces[id] === undefined);
    if (late.length) { Promise.all(late.map((id) => loadExtra(id, pieces))).then(draw); return; }
    const worn = want.filter((id) => pieces[id]), key = worn.join();
    if (key === shown) return;
    const old = rig.mesh.geometry, fresh = skinGeometry(assemble(worn, pieces), rig.skin);
    shown = key; rig.mesh.geometry = fresh;
    if (rig.ghost) rig.ghost.geometry = fresh;
    old.dispose();
  }
  if (fits) loadClothes().then((all) => { pieces = all; draw(); });
  return { set(next) { off = next ?? {}; draw(); } };
}
