// valleyWater.js — น้ำของแผนที่ใหญ่ : อ่างสองแห่ง + น้ำไหลทุกสายเป็นรูปเดียว + ละออง · ภาพสะท้อนรอบอ่างถ่ายครั้งเดียวตอนป่าขึ้นครบ
import { CubeCamera, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, Shape, ShapeGeometry, WebGLCubeRenderTarget } from 'three';
import { UNIT, VALLEY } from './configValley.js';
import { WATER_NIGHT as WN } from './configValleyNight.js';
import { SPILL, WATER_LOOK as L } from './configWater.js';
import { valleyFlow } from './valleyFlow.js';
import { GRID, LAKES, landY } from './valleyLand.js';
import { flowMaterial, lakeMaterial, waterLight } from './waterShade.js';
import { createSpray } from './waterSpray.js';

/** ความลึกใต้ผิวอ่าง (เมตร) เป็นภาพ ช่องละหนึ่งจุดตารางพื้น */
function bathymetry({ pts, y }) {
  const lo = (k) => Math.min(...pts.map((p) => p[k])) - GRID.step, hi = (k) => Math.max(...pts.map((p) => p[k])) + GRID.step, x0 = lo('x'), z0 = lo('z'), w = Math.ceil((hi('x') - x0) / GRID.step), h = Math.ceil((hi('z') - z0) / GRID.step), data = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = DataUtils.toHalfFloat((y - landY(x0 + (i + 0.5) * GRID.step, z0 + (j + 0.5) * GRID.step)) / UNIT);
  const map = new DataTexture(data, w, h, RedFormat, HalfFloatType); map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
  return { map, box: [x0, z0, w * GRID.step, h * GRID.step] };
}
function lake(v, light, shape, boil) {
  const geo = new ShapeGeometry(new Shape(shape.pts.map((p) => ({ x: p.x, y: -p.z })))).rotateX(-Math.PI / 2), mesh = new Mesh(geo, lakeMaterial(light, bathymetry(shape), boil));
  mesh.position.y = shape.y; mesh.name = 'valleyLake'; v.scene.add(mesh);
  return mesh;
}
/** ช่วงความมืดของภาพสะท้อน (0 กลางวัน · 1 เย็น/เช้า · 2 คืน) มีระยะกันสลับไปมา จึงถ่ายใหม่ไม่เกินไม่กี่ครั้งต่อวันเกม */
function bandOf(dark, prev) {
  const [lo, hi] = WN.bands, h = WN.hysteresis;
  if (prev < 0) return dark < lo ? 0 : dark < hi ? 1 : 2;
  if (prev === 0) return dark < lo + h ? 0 : dark < hi ? 1 : 2;
  if (prev === 2) return dark > hi - h ? 2 : dark > lo - h ? 1 : 0;
  return dark <= lo - h ? 0 : dark >= hi + h ? 2 : 1;
}
/** → { update(), reflect() } · reflect = ถ่ายภาพรอบอ่างใหม่ (เรียกเมื่อฉากครบ หรือช่วงแสงเปลี่ยน) */
export function createValleyWater(v) {
  const light = waterLight(v), flow = valleyFlow(), { boil } = flow, main = boil && lake(v, light, LAKES[0], null);
  if (boil) lake(v, light, LAKES[1], { x: boil.x, z: boil.z, r: SPILL.boil * UNIT });
  const stream = new Mesh(flow.geometry, flowMaterial(light)); stream.name = 'valleyFlow'; stream.frustumCulled = false; v.scene.add(stream);
  const spray = createSpray(v, light, flow.falls), u = main?.material.uniforms; let shot = null, eye = null, ready = false, band = -1;
  light.tick();
  if (!main) return { flow, reflect() {}, update: light.tick };   // ไม่มีอ่าง = ไม่มีภาพสะท้อนให้ถ่าย
  function reflect() {
    shot ??= new WebGLCubeRenderTarget(L.env, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    eye ??= new CubeCamera(0.3, VALLEY.far, shot);
    const { uCore, uEnv, uHas } = u, fog = v.scene.fog, was = [fog.near, fog.far];
    fog.near = Math.max(fog.near, VALLEY.view.fog[0]); fog.far = Math.max(fog.far, VALLEY.view.fog[1]);
    light.tick(); light.mark(light.lum()); band = bandOf(v.dark ?? 0, -1); ready = true;
    uCore.value.y = LAKES[0].y; eye.position.copy(uCore.value); eye.position.y += L.envLift;
    main.visible = spray.visible = false; eye.update(v.renderer, v.scene); main.visible = spray.visible = true;
    fog.near = was[0]; fog.far = was[1]; uEnv.value = shot.texture; uHas.value = 1;
  }
  return { flow, reflect, update() { light.tick(); if (ready && bandOf(v.dark ?? 0, band) !== band) reflect(); } };
}
