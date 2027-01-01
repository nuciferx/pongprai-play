// valleyFloor.js — วัสดุพื้นของแผนที่ใหญ่ : ลายพื้นชุดเดียวกับทุ่งล่าสัตว์ + เงาหย่อมพงและลายหญ้าไกลจนสุดสายตา (ที่ซึ่งไม่มีกอหญ้าจริงแล้ว)
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, Vector2 } from 'three';
import { VALLEY_FLOOR as F } from './configMeadow.js';
import { floorMaterial, groundPattern } from './huntingGround.js';
import { thicketMap } from './valleyMeadow.js';

function thicketTexture() {
  const m = thicketMap(), tex = new DataTexture(m.data, m.w, m.h, RedFormat);
  Object.assign(tex, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8, unpackAlignment: 1, needsUpdate: true });
  return { tex, from: new Vector2(m.x0, m.z0), size: new Vector2(m.wide, m.deep) };
}
const n = (x) => x.toFixed(3), [G0, G1] = F.grain;
const GRASS_LINE = 'vec3 soil =';
const FAR_GRASS = `float tall = texture2D(uThick, (vFloor - uThickFrom) / uThickSize).r, off = smoothstep(${n(F.from[0])}, ${n(F.from[1])}, distance(vFloor, cameraPosition.xz));
      vec3 g0 = texture2D(uTile, vFloor / ${n(G0)}).rgb, g1 = texture2D(uTile, vFloor.yx / ${n(G1)} + 0.21).rgb;
      grass = mix(grass, uLush * (0.55 + 0.5 * g0.b + 0.4 * g1.r) * (0.75 + 0.5 * dot(diffuseColor.rgb, vec3(1.2))), off * ${n(F.veil)});
      grass = mix(grass, uTall * (0.7 + 0.6 * g1.r), tall * mix(${n(F.near)}, ${n(F.far)}, off));
      `;
export function valleyFloor(v) {
  const mat = floorMaterial(groundPattern(v)), before = mat.onBeforeCompile, T = thicketTexture();
  mat.onBeforeCompile = (sh) => {
    before(sh);
    Object.assign(sh.uniforms, { uThick: { value: T.tex }, uThickFrom: { value: T.from }, uThickSize: { value: T.size }, uTall: { value: new Color(F.tall) }, uLush: { value: new Color(F.lush) } });
    sh.fragmentShader = 'uniform sampler2D uThick; uniform vec2 uThickFrom; uniform vec2 uThickSize; uniform vec3 uTall; uniform vec3 uLush;\n' + sh.fragmentShader.replace(GRASS_LINE, FAR_GRASS + GRASS_LINE).replaceAll('vLane.y', 'abs(vLane.y)');   // ระยะข้างมีเครื่องหมาย กลางทางจึงเรียบแม้ช่องพื้นหยาบ
  };
  mat.customProgramCacheKey = () => 'valley-floor';
  return mat;
}
