// valleyRoadView.js — ภาพทางหลวงเก่า : ผืนยางผืนเดียวแนบพื้น · ลายสึกวาดจากผัง valleyRelics.js ลงแผ่นเดียวตอนเปิด (R = ยังมียาง · G = เส้นสี · B = ขอบรอยและเส้นบาง) · หญ้าขึ้นตามรอย
import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { mix, rgb } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { RELIC_ROAD as R, RELIC_TUFT as T } from './configRelics.js';
import { UNIT, VALLEY_TUFT } from './configValley.js';
import { height } from './valleyPlan.js';
import { ROAD, paved, roadHalf, roadLift } from './valleyRelics.js';
import { tuft, tuftMaterial } from './valleyTuft.js';

const LONG = R.x1 - R.x0, EDGE = R.half + 0.2;

/* ---------- ลายสึก ---------- */
/** ผืนวาดหนึ่งช่องสี : พิกัดเมตร */
function layer(paint) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true }); canvas.width = Math.round(LONG * R.px); canvas.height = Math.round(EDGE * 2 * R.px);
  c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height); c.setTransform(R.px, 0, 0, R.px, -R.x0 * R.px, EDGE * R.px); c.lineJoin = 'round'; c.lineCap = 'round'; paint(c);
  return c.getImageData(0, 0, canvas.width, canvas.height).data;
}
const trace = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z))); c.closePath(); };
const outline = () => [-1, 1].flatMap((s) => { const row = ROAD.sides[s < 0 ? 0 : 1].map((h, i) => ({ x: R.x0 + i * R.step, z: s * h })); return s < 0 ? row : row.reverse(); });
function tar(c) {
  c.fillStyle = '#fff'; trace(c, outline()); c.fill();
  c.fillStyle = '#000'; for (const pts of ROAD.cuts) { trace(c, pts); c.fill(); }
}
/** เส้นกลางเส้นเดียวตลอดผืน สีหลุดเป็นหย่อม */
function dashes(c) {
  const [on, off, wide] = R.dash, rng = makeRng(R.seed + 5); c.fillStyle = '#fff';
  for (let x = R.x0; x < R.x1; x += on + off) c.fillRect(x, -wide / 2, on, wide);
  c.fillStyle = 'rgba(0,0,0,.7)'; for (let x = R.x0; x < R.x1; x += 0.16) if (rng() < 0.5) { c.beginPath(); c.arc(x + rng() * 0.2, (rng() - 0.5) * wide * 1.2, 0.02 + rng() ** 2 * 0.11, 0, 7); c.fill(); }
}
/** ขอบรอยคล้ำ เส้นบางตามร่องล้อ */
function rims(c) {
  const line = (pts, w, a) => { c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = w; c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.stroke(); };
  for (const h of ROAD.hairs) line(h, 0.035, 0.75);
  for (const k of ROAD.cracks) line(k.pts, 0.05, 0.9);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.13; for (const pts of [...ROAD.cuts, outline()]) { trace(c, pts); c.stroke(); }
}
function wearMap() {
  const canvas = document.createElement('canvas'); canvas.width = Math.round(LONG * R.px); canvas.height = Math.round(EDGE * 2 * R.px);
  const c = canvas.getContext('2d'), out = c.createImageData(canvas.width, canvas.height), rows = [tar, dashes, rims].map(layer);
  for (let i = 0; i < out.data.length; i += 4) { for (let k = 0; k < 3; k++) out.data[i + k] = rows[k][i]; out.data[i + 3] = 255; }
  c.putImageData(out, 0, 0);
  const tex = new CanvasTexture(canvas); tex.flipY = false; tex.anisotropy = 8; return tex;
}

/* ---------- ผืนยาง ---------- */
/** สีไล่ต่อเนื่องทั้งผืน : ร่องล้อจาง ฝุ่นเกาะขอบและปลาย */
function shadeAt(x, z) {
  const [light, dark] = R.ink.map(rgb), tone = mix(light, dark, soft(x * 0.16, z * 0.35, 23)), wheel = ramp(0.55, 0.1, Math.abs(Math.abs(z) - R.hair.wheel)) * 0.45;
  const dust = Math.max(0.6 * ramp(0.9, 0, roadHalf(x, z) - Math.abs(z)), 0.9 * ramp(R.lift[0], 0, roadLift(x)), 0.45 * ramp(0.55, 0.8, soft(x * 0.3, z * 0.5, 47)));
  return mix(mix(tone, rgb(R.wheel), wheel), rgb(R.dust), dust);
}
function sheet() {
  const nx = Math.round(LONG), nz = 10, pos = [], col = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = R.x0 + LONG * i / nx, z = EDGE * (j / nz * 2 - 1), gx = x * UNIT, gz = (z + R.z) * UNIT;
    pos.push(gx, height(gx, gz) + roadLift(x) * UNIT, gz); col.push(...shadeAt(x, z)); uv.push(i / nx, j / nz);
    if (i && j) { const a = i * (nz + 1) + j, b = a - nz - 1; idx.push(b - 1, b, a, b - 1, a, a - 1); }
  }
  const geo = new BufferGeometry(); for (const [k, list, n] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2]]) geo.setAttribute(k, new Float32BufferAttribute(list, n));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function surface() {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, map: wearMap(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLine: { value: new Color(R.line) }, uRim: { value: new Color(R.rim) } });
    sh.fragmentShader = 'uniform vec3 uLine; uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'vec3 wear = texture2D(map, vMapUv).rgb; diffuseColor.a = wear.r;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uLine, wear.g * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, uRim, wear.b * 0.8);');
  };
  return mat;
}

/* ---------- หญ้าตามรอย ---------- */
function spots(rng) {
  const out = [], add = (x, z, k) => { if (!paved(x, z)) out.push([x, z, k]); };
  for (const { pts } of ROAD.cracks) for (let i = 1; i < pts.length; i++) {
    const [ax, az, aw] = pts[i - 1], [bx, bz, bw] = pts[i], n = Math.hypot(bx - ax, bz - az) * T.crack * Math.min(2.5, (aw + bw) / 2 / R.crack.wide[1]);
    for (let k = rng(); k < n; k++) { const t = rng(), w = aw + (bw - aw) * t; add(ax + (bx - ax) * t + (rng() - 0.5) * w, az + (bz - az) * t, Math.min(1, 0.45 + w)); }
  }
  for (const h of ROAD.holes) for (let k = 0; k < T.hole; k++) add(h.x + (rng() - 0.5) * h.r * 2, h.z + (rng() - 0.5) * h.r * 1.5, 0.9);
  for (const s of [-1, 1]) ROAD.sides[s < 0 ? 0 : 1].forEach((h, i) => { if (rng() < T.edge) add(R.x0 + i * R.step, s * (h + 0.05 + rng() * 0.3), 0.85); });
  return out;
}
function weeds(v) {
  const rng = makeRng(R.seed + 1), at = spots(rng), player = new Vector2(), pose = new Object3D(), tone = new Color();
  const mesh = new InstancedMesh(tuft(VALLEY_TUFT.looks[T.look]), tuftMaterial(v, player, player, T.fade, 'relic'), at.length);
  at.forEach(([mx, mz, k], i) => {
    const x = mx * UNIT, z = (mz + R.z) * UNIT, w = T.wide * k * (0.7 + rng() * 0.6); pose.position.set(x, height(x, z) - 0.01, z); pose.rotation.y = rng() * 6.28; pose.scale.set(w, (T.tall[0] + (T.tall[1] - T.tall[0]) * rng()) * k, w); pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, tone.setRGB(...(rng() < 0.35 ? VALLEY_TUFT.gold : VALLEY_TUFT.green)));
  });
  mesh.name = 'relicWeeds'; mesh.computeBoundingSphere(); v.scene.add(mesh);
  return (p) => player.set(p.x, p.z);
}
/** → { update(at) } */
export function createOldRoad(v) {
  const mesh = new Mesh(sheet(), surface()); mesh.name = 'relicRoad'; mesh.receiveShadow = true; v.scene.add(mesh);
  return { update: weeds(v) };
}
