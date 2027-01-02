// valleyTreeInk.js — ย้อมต้นไม้ของแผนที่ใหญ่ตาม DRY_WOODS ในเชดเดอร์ : ชนิดละ 3 แบบจากโมเดลเดียว ไม่เพิ่มภาพและไม่เพิ่มรอบวาด
// ลำต้น = สีตามความสูง + รอยลอก บนลายเปลือกเดิม (เหลือแค่เข้มอ่อน) · ใบ = สีจากตาราง ช่อที่เกินสัดส่วนถูกยุบ · แบบของต้นอยู่ใน instanceColor.g
import { Color, MeshDepthMaterial, MeshLambertMaterial } from 'three';
import { DRY_WOODS, WOODS_LOOK } from './mood/configWoods.js';
import { evenLight } from './leafSolid.js';

export const TONES = 3;
const colors = (rows, mute = 0) => rows.flatMap((r) => r.filter((c) => typeof c === 'string').map((c) => { const ink = new Color(c), grey = (ink.r + ink.g + ink.b) / 3; return ink.lerp(new Color(grey, grey, grey), mute); }));
const PICK = `uniform float uPick;
  int toneAt() {
  #ifdef USE_INSTANCING_COLOR
    return int(instanceColor.g + 0.5);
  #else
    return int(uPick + 0.5);
  #endif
  }
  float shadeAt() {
  #ifdef USE_INSTANCING_COLOR
    return instanceColor.r;
  #else
    return 1.0;
  #endif
  }\n`;
const BEGIN = '#include <begin_vertex>', after = (sh, head, body) => { sh.vertexShader = PICK + head + sh.vertexShader.replace(BEGIN, `${BEGIN}\n${body}`); };
const paint = (sh, head, body) => { sh.fragmentShader = head + sh.fragmentShader.replace('#include <map_fragment>', body).replace('#include <color_fragment>', ''); };
const DROP = 'if (aLeaf.b >= uKeep[toneAt()]) transformed = vec3(0.0);';   // ทุกมุมของใบรวมเป็นจุดเดียว = ไม่ถูกวาด

const MODES = {
  leaf(sh) {
    after(sh, 'attribute vec3 aLeaf; uniform float uKeep[3]; uniform vec3 uLeaf[15]; varying vec3 vInk;\n', `vInk = uLeaf[toneAt() * 5 + int(aLeaf.g + 0.5)] * aLeaf.r * shadeAt(); ${DROP}`);
    paint(sh, 'varying vec3 vInk;\n', 'diffuseColor.rgb = vInk;');
  },
  frond(sh) {
    after(sh, 'uniform vec2 uTall; uniform vec3 uLeaf[15]; varying vec3 vInk;\n', 'vInk = mix(uLeaf[toneAt() * 5], uLeaf[toneAt() * 5 + 3], smoothstep(0.05, 0.8, position.y / uTall.x)) * shadeAt();');
    paint(sh, 'varying vec3 vInk;\n', 'diffuseColor.rgb = vInk;');
  },
  bark(sh) {
    after(sh, 'uniform vec2 uTall; varying vec3 vCell; varying vec3 vBark;\n', 'vCell = position / uTall.x; vBark = vec3(clamp(max(position.y / uTall.x, length(position.xz) / uTall.y * 0.9), 0.0, 1.0), shadeAt(), float(toneAt()));');
    paint(sh, 'uniform vec3 uBark[12]; uniform float uPeel[3]; varying vec3 vCell; varying vec3 vBark;\n', `
      int tone = int(vBark.z + 0.5) * 4; float up = vBark.x;
      vec3 ink = mix(mix(uBark[tone], uBark[tone + 1], smoothstep(0.0, 0.13, up)), uBark[tone + 2], smoothstep(0.14, 0.7, up));
      float row = floor(vCell.y * 38.0); vec3 cell = vec3(floor(vCell.x * 84.0 + fract(row * 0.37)), row, floor(vCell.z * 84.0 + fract(row * 0.61)));
      if (up < 0.8 && fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719)) + float(tone)) * 43758.5453) < uPeel[tone / 4] * 0.62) ink = mix(ink, uBark[tone + 3], 0.65);
      #ifdef USE_MAP
        vec3 grain = texture2D(map, vMapUv).rgb, mean = texture2D(map, vMapUv, 12.0).rgb;
        ink *= clamp(mix(1.0, dot(grain, vec3(1.0)) / max(0.02, dot(mean, vec3(1.0))), ${WOODS_LOOK.detail.toFixed(2)}), 0.45, 1.5);
      #endif
      diffuseColor.rgb = ink * vBark.y * ${WOODS_LOOK.bright.toFixed(2)};`);
  },
};
function uniformsOf(id, size) {
  const D = DRY_WOODS[id];
  return { uPick: { value: 0 }, uTall: { value: size }, uKeep: { value: [...D.keep] }, uLeaf: { value: colors(D.leaf, WOODS_LOOK.mute) }, uBark: { value: colors(D.bark) }, uPeel: { value: D.bark.map((b) => b[4]) } };
}
/** วัสดุของชิ้นหนึ่ง : mode = leaf | bark | frond · size = Vector2(สูง, ครึ่งกว้าง) ของโมเดล · ใช้ตรง ๆ ตอนถ่ายภาพต้นไกล และเป็นฐานของต้นใกล้ */
export function inkMaterial(id, mode, base, size) {
  const uniforms = uniformsOf(id, size), mat = mode === 'leaf' ? new MeshLambertMaterial({ side: 2 }) : new MeshLambertMaterial({ map: base.map, side: base.side });
  const ink = (sh) => { Object.assign(sh.uniforms, uniforms); MODES[mode](sh); };
  Object.assign(mat.userData, { mode, leaf: mode === 'leaf' });
  mat.onBeforeCompile = (sh) => { if (mode === 'leaf') evenLight(sh); ink(sh); }; mat.customProgramCacheKey = () => `tree-ink-${mode}`;
  return { mat, ink, pick: (k) => { uniforms.uPick.value = k; }, depth: mode === 'leaf' ? thinShadow(uniforms) : undefined };
}
/** เงาของใบต้องหายตามใบที่ยุบ */
function thinShadow(uniforms) {
  const mat = new MeshDepthMaterial({ side: 2 });
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uniforms); after(sh, 'attribute vec3 aLeaf; uniform float uKeep[3];\n', DROP); }; mat.customProgramCacheKey = () => 'tree-ink-shadow';
  return mat;
}
