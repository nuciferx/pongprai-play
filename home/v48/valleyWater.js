// valleyWater.js — น้ำของแผนที่ใหญ่ : อ่างสองแห่ง + น้ำไหลทุกสายเป็นรูปเดียว + ละออง · ภาพสะท้อนรอบอ่างถ่ายครั้งเดียวตอนป่าขึ้นครบ
import { CubeCamera, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, Shape, ShapeGeometry, WebGLCubeRenderTarget } from 'three';
import { UNIT, VALLEY } from './configValley.js';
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
/** → { update(), reflect() } · reflect = ถ่ายภาพรอบอ่างใหม่ (เรียกเมื่อฉากครบ หรือแสงเปลี่ยน) */
export function createValleyWater(v) {
  const light = waterLight(v), flow = valleyFlow(), { boil } = flow, main = lake(v, light, LAKES[0], null);
  lake(v, light, LAKES[1], { x: boil.x, z: boil.z, r: SPILL.boil * UNIT });
  const stream = new Mesh(flow.geometry, flowMaterial(light)); stream.name = 'valleyFlow'; stream.frustumCulled = false; v.scene.add(stream);
  const spray = createSpray(v, light, flow.falls), u = main.material.uniforms; let shot = null;
  light.tick();
  return { flow, update: light.tick, reflect() {
    shot ??= new WebGLCubeRenderTarget(L.env, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const eye = new CubeCamera(0.3, VALLEY.far, shot), { uCore, uEnv, uHas } = u; uCore.value.y = LAKES[0].y;
    eye.position.copy(uCore.value); eye.position.y += L.envLift; main.visible = spray.visible = false; eye.update(v.renderer, v.scene); main.visible = spray.visible = true;
    uEnv.value = shot.texture; uHas.value = 1;
  } };
}
