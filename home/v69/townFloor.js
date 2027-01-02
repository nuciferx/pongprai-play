// townFloor.js — พื้นของแผนที่ในเมืองแบบเดียวกับทุ่ง : ลายใบหญ้า กรวด รอยล้อ และดินเปียก ผสมในเชดเดอร์ (ลายซ้ำจาก huntingGround.js)
import { Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { Bucket } from 'quad/mesh.js';
import { groundPattern } from './huntingGround.js';
import { COVER, COVER_GLSL, FLOOR_COVER, FLOOR_SNOW } from './mood/cover.js';
import { terrain } from './townGround.js';

const VARY = 'varying vec3 vLane; varying vec2 vFloor;\n';
function material(tex, { dirt, dust, mud }) {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, COVER, { uTile: { value: tex }, uDirt: { value: new Color(dirt) }, uDust: { value: new Color(dust) }, uMud: { value: new Color(mud) } });
    sh.vertexShader = 'attribute vec3 aLane;\n' + VARY + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane; vFloor = position.xz;');
    sh.fragmentShader = 'uniform sampler2D uTile; uniform vec3 uDirt; uniform vec3 uDust; uniform vec3 uMud;\n' + COVER_GLSL + VARY + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 a = texture2D(uTile, vFloor / 4.2).rgb, b = texture2D(uTile, vFloor.yx / 11.3 + 0.37).rgb;
      float rough = (b.b - 0.5) * 1.5 + (a.b - 0.5) * 0.7;
      float dirt = smoothstep(0.2, -0.2, vLane.x + rough);
      float rut = smoothstep(0.26, 0.05, abs(vLane.y - 0.62 + (b.b - 0.5) * 0.25));
      float crown = smoothstep(0.34, 0.1, vLane.y + rough * 0.35) * smoothstep(0.46, 0.62, b.b + a.r * 0.25);
      dirt *= 1.0 - 0.6 * crown;
      float wet = smoothstep(0.7, -0.35, vLane.z + rough * 0.8);
      vec3 grass = diffuseColor.rgb * (0.62 + 0.8 * a.r) * (0.9 + 0.2 * b.b);
      vec3 soil = mix(uDirt, uDust, clamp(b.b * 0.9 + a.b * 0.3 - 0.1, 0.0, 1.0)) * (0.62 + 0.76 * a.g) * (1.0 - 0.24 * rut);
      soil = mix(soil, uMud * (0.7 + 0.6 * a.g), wet * 0.85 * (1.0 - 0.7 * uSoilK));${FLOOR_COVER}
      float rim = smoothstep(0.5, 0.0, abs(vLane.x + rough)) * 0.16;
      diffuseColor.rgb = mix(grass, soil, max(dirt, wet * 0.9)) * (1.0 - rim);${FLOOR_SNOW}`);
  };
  return mat;
}
/** o = กรอบและสีดิน (configYard.js) · color(x, z, k) = สีหญ้าต่อจุด · lane(x, z) → [นอกขอบทาง, ห่างกลางทาง, นอกขอบหล่ม] (ติดลบ = ข้างใน) */
export function createTownFloor(v, o, { height, color, lane }) {
  const b = new Bucket();
  terrain(b, { ...o, height, color });
  const geo = b.geometry(), out = [];
  for (let i = 0; i < b.pos.length; i += 3) out.push(...lane(b.pos[i], b.pos[i + 2]));
  geo.setAttribute('aLane', new Float32BufferAttribute(out, 3));
  const mesh = new Mesh(geo, material(groundPattern(v), o));
  mesh.receiveShadow = true; v.scene.add(mesh);
  return mesh;
}
