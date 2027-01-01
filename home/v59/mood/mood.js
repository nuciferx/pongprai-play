// mood.js — ประกอบบรรยากาศของแผนที่หนึ่ง : moodOf(id) ก่อนสร้างฉาก (วัสดุถามจาก v.mood) · createMood(m) หลังมีตัวเรา · ไม่มีในตาราง = null ภาพเดิม
import { MOOD, MOOD_OFF, MOOD_PARAM } from './configMood.js';
import { COVER, WIND, capped } from './cover.js';
import { createFlakes } from './moodFlakes.js';
import { createMoodLight } from './moodLight.js';
import { createRidge } from './moodRidge.js';
import { byGust, gustAt, snowAt } from './moodRules.js';
import { createTracks } from './moodTracks.js';
import { winterTree } from './moodTrees.js';
import { windBed } from './moodWindBed.js';

const off = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get(MOOD_PARAM) === MOOD_OFF;
/** ค่าของแผนที่นี้ + วัสดุที่ฉากขอใช้ : solid(mat) = ของแข็งที่หิมะเกาะ · leaf herb = พุ่มไม้ ผักป่า · tree(...) = ต้นไม้ · sunk(x, z) = หญ้าเตี้ยโผล่พ้นหิมะกี่ส่วน · water = สีน้ำ */
export function moodOf(id) {
  const M = off() ? null : MOOD[id], C = M?.cover;
  COVER.uStraw.value = C?.straw ?? 0; COVER.uFall.value = C?.fall ?? 0; COVER.uFrost.value = C?.frost ?? 0; COVER.uSoilK.value = C?.soilK ?? 0;
  if (!M) return null;
  COVER.uStrawLow.value.set(C.low); COVER.uStrawHigh.value.set(C.high); COVER.uSoil.value.set(C.soil); COVER.uSnow.value.set(C.snow);
  return { look: M, water: M.water, sunk: (x, z) => 1 - C.buried * snowAt(x, z, C.fall), solid: (mat) => capped(mat.clone()), leaf: (mat) => capped(mat, { ...M.leaf, more: 0 }), herb: (mat) => capped(mat, { ...M.herb, more: -0.1 }), tree: (species, part, mat) => winterTree(M.trees, species, part, mat) };
}

/** ไม้ลั่นเป็นครั้งคราวเมื่อลมแรง */
function creaks(sound, D) {
  let wait = D.creakEvery[1];
  return (dt, k) => { if ((wait -= dt * (0.3 + k)) > 0) return; wait = byGust(D.creakEvery, Math.random()); sound.play('creak', D.creak * (0.4 + 0.6 * k), { pan: Math.random() * 1.6 - 0.8, pitch: 0.55 + Math.random() * 0.35 }); };
}
export function createMood(m) {
  const { v, S, g, hero, sound } = m, M = v.mood?.look; if (!M) return null;
  const light = createMoodLight(v, M.light), flakes = createFlakes(v, M.flakes), ridge = createRidge(v, M.ridge), W = M.wind, dir = { x: Math.cos(W.dir), z: Math.sin(W.dir) };
  const tracks = createTracks(v, S, { herd: () => m.rules.herd ?? [], rider: () => (g.ride ? 'horse' : 'hero') }), bed = sound.bed(windBed, M.sound.loud), creak = creaks(sound, M.sound);
  return {
    /** เรียกหลัง v.light และ v.follow */
    update(dt, t, dark) {
      const k = W.calm + (W.gust - W.calm) * gustAt(t), speed = byGust(W.speed, k), lean = byGust(W.lean, k);
      light.update(dark, k); ridge.update(); flakes.update(dt, { x: dir.x * speed, z: dir.z * speed });
      WIND.uSway.value = byGust(W.sway, k); WIND.uLean.value.x = dir.x * lean; WIND.uLean.value.y = dir.z * lean;
      tracks.update(hero.at); bed.set(k); creak(dt, k);
    },
  };
}
