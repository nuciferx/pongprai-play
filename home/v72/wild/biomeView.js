// biomeView.js — ภาพของเขตเขียวและหิมะบนแผนที่สุ่ม : ต่อท้ายเชดเดอร์ของหญ้า ต้นไม้ใกล้ ต้นไม้ไกล และหิน · ตารางเขตมาจาก biome.js
import { Color, DataTexture, LinearFilter, RGFormat, Vector2 } from 'three';
import { BIOMES } from './biome.js';
import { BIOME_LOOK as L } from './configBiome.js';

const n = (v) => v.toFixed(4), ink = (hex) => { const c = new Color(hex); return `vec3(${n(c.r)}, ${n(c.g)}, ${n(c.b)})`; };
const LUMA = 'vec3(0.3, 0.59, 0.11)';
export const SNOW = ink(L.ink.snow), SNOW_SHADE = ink(L.ink.shade), LUSH = ink(L.ink.lush), FRESH = ink(L.ink.fresh), LOAM = ink(L.ink.loam);
function table() {
  const { data, nx, nz, step, x0, z0 } = BIOMES, tex = new DataTexture(data, nx, nz, RGFormat);
  Object.assign(tex, { minFilter: LinearFilter, magFilter: LinearFilter, unpackAlignment: 1, needsUpdate: true });
  return { uBio: { value: tex }, uBioFrom: { value: new Vector2(x0, z0) }, uBioSize: { value: new Vector2(nx * step, nz * step) }, uBioHalf: { value: step / 2 } };
}
let shared = null;
export const bioUniforms = () => (shared ??= table());
/** bioAt(จุดบนพื้นโลก) → (เขียว, หิมะ) */
export const BIO_GLSL = 'uniform sampler2D uBio; uniform vec2 uBioFrom; uniform vec2 uBioSize; uniform float uBioHalf; vec2 bioAt(vec2 p) { return texture2D(uBio, (p - uBioFrom + uBioHalf) / uBioSize).rg; }\n';
const LAST = '#include <alphatest_fragment>';   // หลังสีของวัสดุเดิมวางครบแล้ว

/** ต่อท้ายวัสดุ : edit(sh) ทำหลังตัวเดิม */
function chain(mat, name, edit) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); Object.assign(sh.uniforms, bioUniforms()); edit(sh); };
  mat.customProgramCacheKey = () => `${key}|bio-${name}`;
  return mat;
}
/** กอหญ้า : เขตเขียวใบสด เขตหิมะปลายขาว */
export const greenGrass = (mat) => chain(mat, 'grass', (sh) => {
  const G = L.grass;
  sh.vertexShader = `${BIO_GLSL}varying vec2 vBio;\n` + sh.vertexShader.replace('vTip = position.y;', 'vTip = position.y; vBio = bioAt(instanceMatrix[3].xz);');
  sh.fragmentShader = 'varying vec2 vBio;\n' + sh.fragmentShader
    .replace('diffuseColor.rgb = strawOf(diffuseColor.rgb);', `vec3 alive = diffuseColor.rgb * ${n(G.dim)}; diffuseColor.rgb = mix(strawOf(diffuseColor.rgb), alive, vBio.r * ${n(G.alive)});`)
    .replace(LAST, `diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, vBio.g * ${n(G.cap)} * smoothstep(0.25, 0.9, vTip));\n${LAST}`);
});
const TREE = L.tree, ALIVE = `${ink(TREE.leaf)} * dot(diffuseColor.rgb, ${LUMA}) * ${n(TREE.gain)}`;
/** ต้นใกล้ : ใบเขียว และหิมะเกาะหน้าที่หงายขึ้น · mode = leaf | frond | bark */
export function nearTree(sh, mode) {
  Object.assign(sh.uniforms, bioUniforms());
  sh.vertexShader = `${BIO_GLSL}varying vec2 vBio; varying vec3 vBioAt;\n` + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvBio = bioAt(instanceMatrix[3].xz); vBioAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = 'varying vec2 vBio; varying vec3 vBioAt;\n' + sh.fragmentShader.replace(LAST, `${mode === 'bark' ? '' : `diffuseColor.rgb = mix(diffuseColor.rgb, ${ALIVE}, vBio.r * ${n(TREE.k)});`}
    vec3 bioUp = normalize(cross(dFdx(vBioAt), dFdy(vBioAt))); diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, smoothstep(0.35, 0.8, abs(bioUp.y)) * vBio.g * ${n(TREE.cap)});\n${LAST}`);
}
/** ป่าไกล (แผ่นภาพ) : ใบแยกจากลำต้นด้วยความสดของสี */
export function farTree(sh) {
  Object.assign(sh.uniforms, bioUniforms());
  sh.vertexShader = `${BIO_GLSL}varying vec2 vBio; varying float vUp;\n` + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvBio = bioAt(aSpot.xz); vUp = position.y;');
  sh.fragmentShader = 'varying vec2 vBio; varying float vUp;\n' + sh.fragmentShader.replace(LAST, `float bioHi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), bioSat = (bioHi - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(bioHi, 0.001);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${ALIVE}, vBio.r * ${n(TREE.k)} * smoothstep(0.3, 0.5, bioSat) * smoothstep(0.12, 0.3, vUp));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, vBio.g * ${n(TREE.far)} * smoothstep(0.1, 0.5, vUp) * smoothstep(0.03, 0.14, dot(diffuseColor.rgb, ${LUMA})));\n${LAST}`);
}
/** หินและของแข็งแบบ InstancedMesh : หิมะเกาะด้านบน */
export const snowCap = (mat) => chain(mat, 'cap', (sh) => nearTree(sh, 'bark'));
