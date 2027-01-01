// moodLight.js — แสงของบรรยากาศ : เรียกต่อจาก v.light ทุกเฟรม (ก่อน ch1/nightView.js หรี่เป็นกลางคืน) · ลมแรงดึงหมอกเข้ามา
import { Color } from 'three';

export function createMoodLight(v, L) {
  const sun = new Color(L.sun), back = new Color(L.back);
  v.sky.color.set(L.air); v.sky.groundColor.set(L.earth);
  return {
    /** dark = ความมืด 0–1 · k = แรงลม 0–1 */
    update(dark, k) {
      const day = 1 - dark, near = 1 - (1 - L.pull) * k;
      v.sun.color.lerp(sun, L.sunK * day); v.sun.intensity *= 1 + (L.sunPower - 1) * day; v.sky.intensity *= 1 + (L.skyPower - 1) * day;
      v.scene.background.lerp(back, L.backK * day); v.scene.fog.color.copy(v.scene.background).multiplyScalar(v.haze = L.haze);
      v.fogDay[0] = v.scene.fog.near = L.fog[0] * near; v.fogDay[1] = v.scene.fog.far = L.fog[1] * near;
    },
  };
}
