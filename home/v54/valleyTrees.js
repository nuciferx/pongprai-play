// valleyTrees.js — ภาพป่าของแผนที่ใหญ่ : ใกล้ตัวเป็นโมเดล TreeGen จริง · ไกลออกไปเป็นภาพของต้นเดียวกันถ่ายรอบตัว 8 มุม (ต้นละ 2 สามเหลี่ยม วาดทั้งป่าครั้งเดียว)
// รอยต่อสองแบบสลับกันทีละจุดภาพตามระยะจากตัวเรา จึงไม่เห็นต้นไม้กระโดดเปลี่ยน
import { Box3, Color, HalfFloatType, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshLambertMaterial, Object3D, OrthographicCamera, PlaneGeometry, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { STAND } from './config.js';
import { VALLEY_TREES as T } from './configValley.js';
import { evenLight, leafMaterial, solidLeaves } from './leafSolid.js';

const IDS = Object.keys(T.kinds), A = T.atlas, HASH = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const loader = new GLTFLoader();
/** ใบแผ่นรูป (วัสดุ alphaTest) → ใบตัดทรงทึบ · ป่าไกลถ่ายจากโมเดลนี้จึงหน้าตาเดียวกัน */
function dress(scene, look) { if (look) scene.traverse((m) => { if (m.isMesh && m.material.alphaTest > 0) { m.geometry = solidLeaves(m.geometry, look); m.material = leafMaterial(); } }); }
async function load(id) {
  const { scene } = await loader.loadAsync(new URL(`./treegen/${T.kinds[id].file}.glb`, import.meta.url).href), parts = [];
  scene.updateMatrixWorld(true); dress(scene, T.kinds[id].leaf);
  const box = new Box3().setFromObject(scene);
  scene.traverse((m) => { if (m.isMesh) parts.push({ geometry: m.geometry, material: m.material, matrix: m.matrixWorld.clone() }); });
  return { id, scene, parts, h: box.max.y, half: Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), tint: T.kinds[id].tint };
}

/* ---------- ถ่ายภาพต้นไม้ลงแผ่นเดียว : แถว = ชนิด · คอลัมน์ = มุม ---------- */
function bake(renderer, models) {
  const target = new WebGLRenderTarget(A.w * A.turns, A.h * models.length, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 });
  const stage = new Scene(), cam = new OrthographicCamera(), was = renderer.getRenderTarget(), clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha(), shadow = renderer.shadowMap.enabled;
  stage.add(new HemisphereLight('#ffffff', '#6c7a60', Math.PI * A.light)); renderer.shadowMap.enabled = false; renderer.setRenderTarget(target); target.scissorTest = true;
  models.forEach((m, row) => {
    stage.add(m.scene); renderer.setClearColor(new Color(A.bleed), 0);
    Object.assign(cam, { left: -m.half, right: m.half, top: m.h, bottom: 0, near: 0.1, far: m.half * 6 + 20 }); cam.updateProjectionMatrix();
    for (let k = 0; k < A.turns; k++) {
      const a = k / A.turns * Math.PI * 2, d = m.half * 3 + 8;
      cam.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); cam.lookAt(0, 0, 0);
      target.viewport.set(k * A.w, row * A.h, A.w, A.h); target.scissor.set(k * A.w, row * A.h, A.w, A.h); renderer.setRenderTarget(target); renderer.clear(); renderer.render(stage, cam);
    }
    stage.remove(m.scene);
  });
  renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha); renderer.shadowMap.enabled = shadow;
  return target.texture;
}

/* ---------- ป่าไกล ---------- */
function farMaterial(tex, rows, eye, reach) {
  const mat = new MeshLambertMaterial({ side: 2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAtlas: { value: tex }, uEye: { value: eye }, uReach: { value: reach } });
    sh.vertexShader = `attribute vec4 aSpot; attribute vec4 aSize; uniform vec2 uEye; uniform vec2 uReach; varying vec2 vUvA; varying float vShade; varying float vMix;
      vec3 facing() { vec2 d = cameraPosition.xz - aSpot.xz; return normalize(vec3(d.x, 0.0001, d.y)); }\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 toCam = facing(), side = vec3(toCam.z, 0.0, -toCam.x);
        vec3 objectNormal = normalize(side * position.x * 1.7 + vec3(0.0, 0.35 + position.y * 0.9, 0.0) + toCam * 0.55);`)
      .replace('#include <begin_vertex>', `vec3 transformed = aSpot.xyz + side * position.x * aSize.x * 2.0 + vec3(0.0, position.y * aSize.y, 0.0);
        float turn = mod(floor((atan(toCam.x, toCam.z) - aSpot.w) / 6.2831853 * ${A.turns.toFixed(1)} + 0.5), ${A.turns.toFixed(1)});
        vUvA = vec2((turn + clamp(position.x + 0.5, 0.01, 0.99)) / ${A.turns.toFixed(1)}, (aSize.z + clamp(position.y, 0.005, 0.99)) / ${rows.toFixed(1)});
        vShade = aSize.w; vMix = smoothstep(uReach.x, uReach.y, distance(aSpot.xz, uEye)) * smoothstep(${T.shy[0].toFixed(1)}, ${T.shy[1].toFixed(1)}, distance(aSpot.xz, cameraPosition.xz));
        if (vMix <= 0.0) transformed = vec3(0.0, -999.0, 0.0);`);
    sh.fragmentShader = 'uniform sampler2D uAtlas; varying vec2 vUvA; varying float vShade; varying float vMix;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `vec4 pic = texture2D(uAtlas, vUvA); if (pic.a < 0.38 || vMix <= ${HASH}) discard; diffuseColor.rgb = pic.rgb / max(pic.a, 0.6) * vShade;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');   // แผ่นภาพไม่มีด้านหลัง
  };
  return mat;
}
function farWoods(trees, models, mat) {
  const geo = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1).translate(0, 0.5, 0), spot = new Float32Array(trees.length * 4), size = new Float32Array(trees.length * 4), row = new Map(models.map((m, i) => [m.id, i]));
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('normal', quad.attributes.normal); geo.setAttribute('uv', quad.attributes.uv);
  trees.forEach((t, i) => { const m = models[row.get(t.id)]; spot.set([t.x, t.y - STAND.sink, t.z, t.yaw], i * 4); size.set([m.half * t.h / m.h, t.h, row.get(t.id), t.shade * m.tint * T.farLight], i * 4); });
  geo.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4)); geo.setAttribute('aSize', new InstancedBufferAttribute(size, 4)); geo.instanceCount = trees.length;
  const mesh = new Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'valleyFarWoods';
  return mesh;
}

/* ---------- ต้นใกล้ ---------- */
/** วัสดุเดิมของต้น + อุโมงค์มองทะลุ + จางตามระยะ (คู่กับ farMaterial) */
function nearMaterial(v, base, eye, reach) {
  const mat = v.seeThrough(STAND.see, base, STAND.seeLow), prior = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    prior(sh); if (base.userData.leaf) evenLight(sh); Object.assign(sh.uniforms, { uEye: { value: eye }, uReach: { value: reach } });
    sh.vertexShader = 'uniform vec2 uEye; uniform vec2 uReach; varying float vMix;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = smoothstep(uReach.x, uReach.y, distance(instanceMatrix[3].xz, uEye));');
    sh.fragmentShader = 'varying float vMix;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vMix > ${HASH}) discard;`);
  };
  mat.customProgramCacheKey = () => `valley-tree-${STAND.seeLow}`;
  return mat;
}
const _pose = new Object3D(), _m = new Matrix4(), _tint = new Color();
/** ชุดวาดของชนิดหนึ่ง : cast = ชุดที่ทอดเงา (รอบตัว) */
function layer(v, model, mats, cast) {
  const meshes = model.parts.map((p, i) => { const m = new InstancedMesh(p.geometry, mats[i], T.cap); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.visible = false; m.name = 'valleyTree'; v.scene.add(m); return m; });
  let n = 0;
  return {
    put(t) {
      if (n >= T.cap) return;
      const k = t.h / model.h; _pose.position.set(t.x, t.y - STAND.sink, t.z); _pose.rotation.set(0, t.yaw, 0); _pose.scale.setScalar(k); _pose.updateMatrix(); _tint.setScalar(t.shade * model.tint);
      meshes.forEach((m, i) => { m.setMatrixAt(n, _m.multiplyMatrices(_pose.matrix, model.parts[i].matrix)); m.setColorAt(n, _tint); }); n++;
    },
    done() { for (const m of meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } n = 0; },
  };
}
const BIN = 12, binOf = (v) => Math.floor(v / BIN);
function bins(trees) {
  const out = new Map();
  for (const t of trees) { const k = `${binOf(t.x)},${binOf(t.z)}`; if (!out.has(k)) out.set(k, []); out.get(k).push(t); }
  return (p, r, visit) => { for (let i = binOf(p.x - r); i <= binOf(p.x + r); i++) for (let j = binOf(p.z - r); j <= binOf(p.z + r); j++) for (const t of out.get(`${i},${j}`) ?? []) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < r) visit(t, d); } };
}

/** trees = ต้นที่เดินถึง · beyond = ต้นบนเนินไกล (ภาพอย่างเดียว) → Promise<{ update(at) }> */
export async function createValleyTrees(v, trees, beyond = []) {
  const models = await Promise.all(IDS.map(load)), far = v.coarse ? T.near.touch : T.near.mouse, reach = new Vector2(far - T.fade, far), eye = new Vector2(1e9, 1e9), around = bins(trees), last = new Vector3(1e9, 0, 0);
  v.scene.add(farWoods([...trees, ...beyond], models, farMaterial(bake(v.renderer, models), models.length, eye, reach)));
  const sets = new Map(models.map((m) => { const mats = m.parts.map((p) => nearMaterial(v, p.material, eye, reach)); return [m.id, { shade: layer(v, m, mats, true), plain: layer(v, m, mats, false) }]; }));
  return { update(at) {
    eye.set(at.x, at.z);
    if (Math.hypot(at.x - last.x, at.z - last.z) < 1) return;
    last.set(at.x, 0, at.z);
    around(at, far + 1.2, (t, d) => { const s = sets.get(t.id); (d < T.shadow ? s.shade : s.plain).put(t); });
    for (const s of sets.values()) { s.shade.done(); s.plain.done(); }
  } };
}
