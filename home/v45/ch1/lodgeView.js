// lodgeView.js — ป้ายไม้ "ที่พัก" พร้อมราคา ตั้งหน้าเรือนของ Martha · ภาพอย่างเดียว ไม่แก้สถานะเกม
import { CanvasTexture, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { CH1_LODGE, LODGE_TEXT } from './configLodge.js';

const WOOD = rgb('#7a5534'), BOARD = rgb('#a87a48'), SIZE = Object.freeze({ w: 0.74, h: 0.42, base: 0.42, post: 0.9 }), PX = 512;
const FONT = '"Noto Sans Thai","Leelawadee UI",Tahoma,sans-serif', INK = '#2f1e12';

function face() {
  const c = document.createElement('canvas'), k = c.getContext('2d'); c.width = PX; c.height = Math.round(PX * SIZE.h / SIZE.w);
  k.fillStyle = '#e9d3a0'; k.fillRect(0, 0, c.width, c.height); k.strokeStyle = '#7a5534'; k.lineWidth = 18; k.strokeRect(9, 9, c.width - 18, c.height - 18);
  k.fillStyle = INK; k.textAlign = 'center'; k.textBaseline = 'middle';
  k.font = `700 104px ${FONT}`; k.fillText(LODGE_TEXT.sign, PX / 2, c.height * 0.36);
  k.font = `700 74px ${FONT}`; k.fillText(`${CH1_LODGE.price} ${LODGE_TEXT.coins}`, PX / 2, c.height * 0.73);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return map;
}
export function createLodgeView({ v, foot }, spot) {
  const y = foot(spot.x, spot.z), b = new Bucket(), p = (dx, dy, dz = 0) => ({ x: spot.x + dx, y: y + dy, z: spot.z + dz });
  for (const side of [-1, 1]) b.box(p(side * (SIZE.w / 2 - 0.05), 0), 0.06, SIZE.post, 0.06, WOOD, 0, tint(WOOD, 1.2));
  b.box(p(0, SIZE.base), SIZE.w + 0.06, SIZE.h, 0.05, BOARD, 0, tint(BOARD, 1.15));
  v.put('lodge', b);
  const mat = new MeshStandardMaterial({ map: face(), roughness: 0.9, side: DoubleSide }), plate = new PlaneGeometry(SIZE.w, SIZE.h - 0.03);
  for (const side of [-1, 1]) {
    const m = new Mesh(plate, mat), at = p(0, SIZE.base + SIZE.h / 2, side * 0.032);
    m.position.set(at.x, at.y, at.z); if (side < 0) m.rotation.y = Math.PI; m.receiveShadow = true; v.scene.add(m);
  }
}
