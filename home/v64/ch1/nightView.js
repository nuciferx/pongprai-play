// nightView.js — กลางคืนมืดจริง : หรี่แสงฟ้ากับแสงอาทิตย์ลงเกือบหมด ฟ้ากับหมอกเป็นสีดำ เห็นได้เฉพาะรอบแสงไฟ · เรียกหลัง v.light ทุกเฟรม
import { Color } from 'three';
import { GLOW } from '../nightGlow.js';
import { NIGHT, NIGHT_OPEN } from './configTorch.js';

const mix = (a, b, k) => a + (b - a) * k;
/** ดวงไฟที่ติดอยู่ในฉาก แรงที่สุดก่อน (กองไฟ คบเพลิง โคมในเมือง) */
function lamps(scene) {
  const out = [];
  scene.traverseVisible((o) => { if (o.isPointLight && o.intensity > 0.05 && o.distance > 0 && !o.userData.hint) out.push(o); });
  return out.sort((a, b) => b.intensity - a.intensity);
}
/** หญ้าไม่รับแสงจริง : บอกตำแหน่งดวงไฟสองดวงแรกให้วัสดุหญ้า */
function glow(scene, k) {
  const [a, b] = k > 0 ? lamps(scene) : [];
  GLOW.uDim.value = mix(1, NIGHT.unlit, k); GLOW.uWarm.value = NIGHT.warm * k;
  for (const [slot, lamp] of [[GLOW.uLampA, a], [GLOW.uLampB, b]]) {
    if (lamp) { lamp.getWorldPosition(slot.value); slot.value.w = lamp.distance; } else slot.value.w = 0;
  }
}
export function createNightView({ v }) {
  const fog = v.scene.fog, day = v.fogDay, N = { ...NIGHT, ...(day[1] > NIGHT_OPEN.wide ? NIGHT_OPEN : null), ...v.mood?.look.night }, black = new Color(N.back), tint = N.moon && [new Color(N.moon), new Color(N.air), new Color(N.earth)], air = v.sky.color.clone(), earth = v.sky.groundColor.clone();
  return {
    /** dark = ความมืด 0–1 ของ v.light (ค่ำค่อย ๆ มืด เช้าค่อย ๆ สว่าง) */
    update(dt, t, dark) {
      const k = dark * dark * (3 - 2 * dark);
      v.sun.intensity *= mix(1, N.sun, k); v.sky.intensity *= mix(1, N.sky, k);
      if (tint) { v.sun.color.lerp(tint[0], k); v.sky.color.copy(air).lerp(tint[1], k); v.sky.groundColor.copy(earth).lerp(tint[2], k); }
      v.scene.background.lerp(black, k); fog.color.copy(v.scene.background).multiplyScalar(v.haze ?? 1);
      fog.near = mix(day[0], Math.min(N.fog[0], v.storm ? day[0] : Infinity), k); fog.far = mix(day[1], Math.min(N.fog[1], v.storm ? day[1] : Infinity), k);   // พายุกลางคืนไม่เห็นไกลกว่ากลางวัน
      glow(v.scene, k);
    },
  };
}
