// pileView.js — กองของที่ยังไม่หยิบ : ผ้าผืนเล็กบนพื้นกับรูปของที่เหลืออยู่ไม่เกินสามอย่าง · ไม่แก้สถานะเกม
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, Sprite, SpriteMaterial, TextureLoader } from 'three';
import { iconOf } from '../play/packGrid.js';
import { srcOf } from '../play/dom.js';

const CLOTH = new CylinderGeometry(0.17, 0.19, 0.012, 9), SKIN = new MeshStandardMaterial({ color: '#8A6A44', roughness: 1, flatShading: true });
const SPOTS = Object.freeze([[0, 0.02], [-0.09, -0.05], [0.09, -0.04]]), SIZE = 0.15, UP = 0.075;
const looks = new Map();
function lookOf(key) {
  if (!looks.has(key)) {
    const map = new TextureLoader().load(srcOf(iconOf(key))); map.colorSpace = SRGBColorSpace;
    looks.set(key, new SpriteMaterial({ map, alphaTest: 0.35 }));
  }
  return looks.get(key);
}
export const pileKey = (d) => `${d.x}|${d.z}|${Object.keys(d.bag).slice(0, SPOTS.length)}`;
/** d = กองใน g.drops · y = ความสูงพื้น */
export function pileOf(d, y) {
  const box = new Group(), cloth = new Mesh(CLOTH, SKIN); cloth.receiveShadow = true; cloth.scale.z = 0.8; box.add(cloth);
  Object.keys(d.bag).slice(0, SPOTS.length).forEach((key, i) => { const s = new Sprite(lookOf(key)); s.scale.setScalar(SIZE); s.position.set(SPOTS[i][0], UP, SPOTS[i][1]); box.add(s); });
  box.position.set(d.x, y + 0.015, d.z);
  return box;
}
