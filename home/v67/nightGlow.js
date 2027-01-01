// nightGlow.js — ความมืดสำหรับวัสดุที่ไม่รับแสง (หญ้า) : มืดลงตามกลางคืน และสว่างส้มรอบดวงไฟสองดวงที่แรงที่สุด
// ค่าเริ่มต้น = กลางวัน ไม่เปลี่ยนภาพ · ผู้ตั้งค่าคือ ch1/nightView.js · วัสดุเรียก glowPatch(sh) ท้าย onBeforeCompile ของตัวเอง
import { Vector4 } from 'three';
import { grassCover } from './mood/cover.js';

/** uDim = ตัวคูณสีตอนไม่มีไฟ (1 = กลางวัน) · uWarm = แรงของแสงไฟ (0 = กลางวัน) · uLampA/B = ตำแหน่งดวงไฟ + ระยะส่อง (0 = ไม่มี) */
export const GLOW = { uDim: { value: 1 }, uWarm: { value: 0 }, uLampA: { value: new Vector4() }, uLampB: { value: new Vector4() } };

export function glowPatch(sh) {
  Object.assign(sh.uniforms, GLOW); grassCover(sh);
  sh.vertexShader = 'varying vec3 vGlowAt;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 glowAt = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      glowAt = instanceMatrix * glowAt;
    #endif
    vGlowAt = (modelMatrix * glowAt).xyz;`);
  sh.fragmentShader = 'uniform float uDim; uniform float uWarm; uniform vec4 uLampA; uniform vec4 uLampB; varying vec3 vGlowAt;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `
    float glowA = uLampA.w > 0.0 ? pow(clamp(1.0 - distance(vGlowAt, uLampA.xyz) / uLampA.w, 0.0, 1.0), 1.7) : 0.0;
    float glowB = uLampB.w > 0.0 ? pow(clamp(1.0 - distance(vGlowAt, uLampB.xyz) / uLampB.w, 0.0, 1.0), 1.7) : 0.0;
    gl_FragColor.rgb *= vec3(uDim) + vec3(1.0, 0.6, 0.3) * min(1.0, glowA + glowB) * uWarm;
    #include <fog_fragment>`);
}
