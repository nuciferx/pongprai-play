// valleyTown.js — ก้อนเมือง Ravenmouth บนแผนที่ใหญ่ (โมเดลชุดเดียวกับลานหน้าประตูและตลาด) + ส่วนที่ยังไม่ปั้นเป็นก้อนดิน + สะพานชั่วคราว + เขื่อน + ป้ายชื่อที่
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { MARKET_DECOR, MARKET_DRESS, MARKET_KIT } from './configMarketYard.js';
import { CLAY, UNIT, VALLEY_BRIDGE as B, VALLEY_CLAY, VALLEY_DAM as DAM, VALLEY_SIGN as SIGN } from './configValley.js';
import { YARD_KIT, YARD_VINES } from './configYard.js';
import * as gate from './gatePlan.js';
import { loadKit, placer, rowsOf } from './kitParts.js';
import * as market from './marketPlan.js';
import { put as putOld, wallSpots } from './marketModels.js';
import { ZONES } from './valleyLand.js';
import { DECK, deckY, fromGate, fromMarket, fromTown, height, laneAt } from './valleyPlan.js';

/** y ในรายการประดับ = สูงจากพื้นลาน → สูงจริงบนแผนที่ใหญ่ */
const lift = (o) => (o.y === undefined ? o : { ...o, y: o.y + height(o.x, o.z) });
const TOWER = 'market_tower';   // หอยามเป็นหลังเดียวกันในสองผัง : ใช้ของลานหน้าประตู

function gateHalf(put) {
  put(gate.BUILDINGS.map(fromGate), (o) => YARD_KIT.node[o.key], true);
  put(gate.PROPS.filter((o) => !o.rig).map(fromGate), (o) => YARD_KIT.node[o.key], false);
  put(rowsOf(YARD_VINES).map(fromGate).map(lift), (o) => o.node, true);
}
function marketHalf(put) {
  const K = MARKET_KIT, nodeOf = (o, i) => { const n = K.node[o.key]; return Array.isArray(n) ? n[i % n.length] : n; };
  put(market.BUILDINGS.filter((o) => o.key !== TOWER).map((o) => fromMarket({ ...o, yaw: K.yaw[o.key] ?? o.yaw })), nodeOf, true);
  put(market.PROPS.filter((o) => !o.rig).map(fromMarket), nodeOf, true);
  put(wallSpots().map(fromMarket), (_, i) => K.walls[(i * 2) % K.walls.length], true);
  put(rowsOf(MARKET_DECOR).map(fromMarket).map(lift), (o) => o.node, true); put(rowsOf(MARKET_DRESS).map(fromMarket).map(lift), (o) => o.node, false);
}
/** บานประตูตะวันตกเปิดค้าง */
function door(v, part) {
  if (!part) return;
  const D = gate.DOOR, hinge = fromGate(D.hinge), mesh = new Mesh(part.geometry.clone().rotateY(D.yaw).translate(D.x - D.hinge.x, 0, D.z - D.hinge.z), part.material);
  mesh.position.set(hinge.x, height(hinge.x, hinge.z), hinge.z); mesh.rotation.y = D.swing; mesh.castShadow = mesh.receiveShadow = true; v.scene.add(mesh);
}
function clay(art) {
  const b = new Bucket(), c = rgb(CLAY), well = market.PROPS.find((o) => o.key === 'market_well'), at = fromMarket(well);
  for (const [, X, Z, w, d, h] of VALLEY_CLAY) { const p = fromTown(X, Z); b.box({ x: p.x, y: height(p.x, p.z) - 0.3, z: p.z }, w, h + 0.3, d, c, 0, tint(c, 1.15)); }
  putOld(b, art, { key: 'market_well_fixed', x: at.x, z: at.z, yaw: 0 }, height(at.x, at.z));
  return b;
}
function bridge() {
  const b = new Bucket(), wood = rgb(B.wood), post = rgb(B.post), n = Math.floor((DECK.z1 - DECK.z0) / B.plank);
  for (let i = 0; i < n; i++) {
    const z = DECK.z0 + (i + 0.5) * B.plank, y = deckY(z) - B.thick;
    b.box({ x: DECK.x, y, z }, B.half * 2 + (i % 3) * 0.08, B.thick, B.plank * 0.9, tint(wood, 0.85 + (i * 7 % 5) * 0.06), 0);
    if (i % 5 === 0) for (const s of [-1, 1]) b.box({ x: DECK.x + s * (B.half + 0.02), y: y - 2.2, z }, 0.18, 2.75, 0.18, post, 0);
  }
  return b;
}
/** ป้ายไม้ชั่วคราว : แผ่นชื่อที่หันตามกล้อง อ่านได้จากไกล */
function board(text) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'); canvas.width = 512; canvas.height = 140;
  c.fillStyle = SIGN.wood; c.fillRect(0, 0, 512, 140); c.fillStyle = SIGN.paper; c.fillRect(10, 10, 492, 120);
  c.fillStyle = SIGN.ink; c.textAlign = 'center'; c.font = '700 50px system-ui, sans-serif'; c.fillText(text.name, 256, 66, 470); c.font = '34px system-ui, sans-serif'; c.fillText(text.th, 256, 112, 470);
  const tex = new CanvasTexture(canvas); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
  return new MeshStandardMaterial({ map: tex, roughness: 0.9, side: 2 });
}
/** ที่ปักป้าย : เลื่อนออกจากกลางที่จนพ้นทาง */
function beside({ x, z }) {
  for (let r = 0; r < 12; r += 1) for (let a = 0; a < 6.2; a += 0.8) { const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }, w = laneAt(p.x, p.z); if (!w || w.edge > 0.8) return p; }
  return { x, z };
}
function signs(v) {
  const poles = new Bucket(), wood = rgb(SIGN.wood), group = new Group(), [w, h] = SIGN.board, plane = new PlaneGeometry(w, h);
  for (const zone of ZONES) {
    if (SIGN.skip.includes(zone.name)) continue;
    const p = beside(zone), y = height(p.x, p.z), mesh = new Mesh(plane, board(zone));
    poles.box({ x: p.x, y: y - 0.3, z: p.z }, 0.16, SIGN.post + 0.3 - h / 2, 0.16, wood, 0);
    mesh.position.set(p.x, y + SIGN.post, p.z); group.add(mesh);
  }
  v.put('valleySigns', poles); v.scene.add(group);
  return () => { for (const m of group.children) m.rotation.y = Math.atan2(v.camera.position.x - m.position.x, v.camera.position.z - m.position.z); };
}
async function dam(v) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(DAM.file, import.meta.url).href);
  scene.scale.setScalar(UNIT); scene.position.set(DAM.x * UNIT, (DAM.y + DAM.lift) * UNIT, DAM.z * UNIT); scene.rotation.y = DAM.turn * Math.PI / 180;
  scene.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); } });
  v.scene.add(scene);
}
/** → { update() } */
export function createValleyTown(v, art) {
  v.put('valleyClay', clay(art)); v.put('valleyBridge', bridge());
  loadKit([...new Set([...YARD_KIT.files, ...MARKET_KIT.files])]).then((kit) => { const put = placer(v, kit, MARKET_KIT.see, height); gateHalf(put); marketHalf(put); door(v, kit.get(YARD_KIT.door)); });
  dam(v).catch((e) => console.warn('โหลดเขื่อนไม่ได้', e.message));
  return { update: signs(v) };
}
