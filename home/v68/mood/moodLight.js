// moodLight.js — แสงของบรรยากาศ : เรียกต่อจาก v.light ทุกเฟรม (ก่อน ch1/nightView.js หรี่เป็นกลางคืน) · ลมแรงดึงหมอกเข้ามา · พายุ : ฟ้ามืดลงก่อน แล้วขาวโพลนรอบตัว
import { Color } from 'three';

const mix = (a, b, k) => a + (b - a) * k;
export function createMoodLight(v, L, Z) {
  const sun = new Color(L.sun), back = new Color(L.back), dusk = new Color(Z.dusk), white = new Color(Z.white);
  v.sky.color.set(L.air); v.sky.groundColor.set(L.earth);
  function tone(day, s) {
    const power = mix(1, Z.duskPower, s.warn * (1 - s.full) * day);
    v.sun.color.lerp(sun, L.sunK * day); v.sun.intensity *= (1 + (L.sunPower - 1) * day) * power * mix(1, Z.sun, s.full * day); v.sky.intensity *= (1 + (L.skyPower - 1) * day) * power * mix(1, Z.sky, s.full);
    v.scene.background.lerp(back, L.backK * day).lerp(dusk, Z.duskK * s.warn * day).lerp(white, Z.whiteK * s.full * day);
    v.scene.fog.color.copy(v.scene.background).multiplyScalar(v.haze = mix(mix(L.haze, Z.duskHaze, s.warn), 1, s.full));
  }
  /** หมอกพายุวัดจากกล้อง จึงบวกระยะกล้องให้เห็นตัวเราชัดเสมอ */
  function fog(k, s) {
    const near = 1 - (1 - L.pull) * Math.min(1, k), D = v.cam.dist * v.cam.near, gust = mix(1, Z.gust, Math.min(1, Math.max(0, (k - 1) * 2)));
    const at = (i) => mix(mix(L.fog[i], Z.duskFog[i], s.warn) * near, i ? D + Z.fog[1] * gust : D * Z.fog[0], s.full);
    v.fogDay[0] = v.scene.fog.near = at(0); v.fogDay[1] = v.scene.fog.far = at(1); v.storm = s.full > 0; v.veil = Math.max(s.full, s.warn * 0.55);
  }
  return {
    /** dark = ความมืด 0–1 · k = แรงลม · s = พายุ { warn, full } */
    update(dark, k, s) { tone(1 - dark, s); fog(k, s); },
  };
}
