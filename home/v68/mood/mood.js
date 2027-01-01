// mood.js — ประกอบบรรยากาศของแผนที่หนึ่ง : moodOf(id) ก่อนสร้างฉาก (วัสดุถามจาก v.mood) · createMood(m) หลังมีตัวเรา · ไม่มีในตาราง = null ภาพเดิม
import { stormAt } from '../ch1/stormRules.js';
import { MOOD, MOOD_OFF, MOOD_OPEN, MOOD_PARAM, MOODS } from './configMood.js';
import { COVER, WIND, capped } from './cover.js';
import { createFlakes } from './moodFlakes.js';
import { createGale } from './moodGale.js';
import { createMoodLight } from './moodLight.js';
import { createRidge } from './moodRidge.js';
import { byGust, gustAt, snowAt } from './moodRules.js';
import { createTracks } from './moodTracks.js';
import { winterTree } from './moodTrees.js';
import { createWall } from './moodWall.js';
import { windBed } from './moodWindBed.js';

const mix = (a, b, k) => a + (b - a) * k;
/** อากาศของแผนที่ : ลิงก์ ?mood=ชื่อ ทับได้เฉพาะแผนที่ที่มีบรรยากาศ */
function pick(id) {
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(MOOD_PARAM);
  if (!MOOD[id] || asked === MOOD_OFF) return null;
  const M = MOODS[asked] ?? MOOD[id], own = MOOD_OPEN[id];
  return own ? { ...M, light: { ...M.light, ...own.light }, night: { ...M.night, ...own.night }, ridge: own.ridge } : M;
}
/** ค่าของแผนที่นี้ + วัสดุที่ฉากขอใช้ : solid(mat) = ของแข็งที่หิมะเกาะ · bare = พุ่มไม้และไม้หนุ่มไม่มีใบ · herb = ผักป่า · tree(...) = ต้นไม้ · sunk(x, z) = หญ้าเตี้ยโผล่พ้นหิมะกี่ส่วน · water = สีน้ำ */
export function moodOf(id) {
  const M = pick(id), C = M?.cover;
  COVER.uStraw.value = C?.straw ?? 0; COVER.uFall.value = C?.fall ?? 0; COVER.uFrost.value = C?.frost ?? 0; COVER.uSoilK.value = C?.soilK ?? 0; COVER.uRipple.value = C?.ripple ?? 0;
  if (!M) return null;
  COVER.uStrawLow.value.set(C.low); COVER.uStrawHigh.value.set(C.high); COVER.uSoil.value.set(C.soil); COVER.uSnow.value.set(C.snow);
  return { look: M, water: M.water, sunk: (x, z) => 1 - C.buried * snowAt(x, z, C.fall), solid: (mat) => capped(mat.clone()), bare: !!M.bare, herb: (mat) => capped(mat, { ...M.herb, more: -0.1 }), tree: (species, part, mat) => winterTree(M.trees, species, part, mat) };
}

/** ไม้ลั่นเป็นครั้งคราวเมื่อลมแรง */
function creaks(sound, D) {
  let wait = D.creakEvery[1];
  return (dt, k) => { if ((wait -= dt * (0.3 + k)) > 0) return; wait = byGust(D.creakEvery, Math.random()); sound.play('creak', D.creak * (0.4 + 0.6 * k), { pan: Math.random() * 1.6 - 0.8, pitch: 0.55 + Math.random() * 0.35 }); };
}
/** พายุ : ผสมค่าปกติกับค่าพายุ → แรงลม และสั่งภาพหิมะคลุม */
function createStorm(m, M) {
  const { v, S, g } = m, Z = M.storm, W = Z.wind, C = Z.cover, gale = [Z.streaks, Z.billows, Z.sand].filter(Boolean).map((F) => ({ F, layer: createGale(v, F) })), wall = Z.wall && createWall(v, Z.wall, M.wind.dir);
  return {
    now: () => stormAt(g, S.id),
    /** k = แรงลมปกติ gust = ลูกกระโชก 0–1 → แรงลมรวม (เกิน 1 ได้) */
    wind: (s, k, gust) => mix(Math.min(1, k + W.warn * s.warn), byGust(W.full, gust), s.full),
    show(s, dt, push, gust) {
      COVER.uFall.value = mix(M.cover.fall, C.fall, s.fresh); COVER.uFrost.value = mix(M.cover.frost, C.frost, s.fresh);
      for (const { F, layer } of gale) layer.update(dt, push, Math.max(s.full, byGust(F.idle, gust)));
      wall?.update(s);
    },
  };
}
export function createMood(m) {
  const { v, S, g, hero, sound } = m, M = v.mood?.look; if (!M) return null;
  const storm = createStorm(m, M), light = createMoodLight(v, M.light, M.storm.light), flakes = createFlakes(v, M.flakes), ridge = M.ridge && createRidge(v, M.ridge), W = M.wind, dir = { x: Math.cos(W.dir), z: Math.sin(W.dir) };
  const tracks = createTracks(v, S, { herd: () => m.rules.herd ?? [], rider: () => (g.ride ? 'horse' : 'hero') }), bed = sound.bed(windBed, M.sound.loud), creak = creaks(sound, M.sound);
  return {
    /** เรียกหลัง v.light และ v.follow */
    update(dt, t, dark) {
      const s = storm.now(), gust = gustAt(t), k = storm.wind(s, W.calm + (W.gust - W.calm) * gust, gust), speed = byGust(W.speed, k) + M.storm.wind.speed * s.full, push = { x: dir.x * speed, z: dir.z * speed }, lean = byGust(W.lean, k);
      light.update(dark, k, s); ridge?.update(s.full); flakes.update(dt, push); storm.show(s, dt, push, gust);
      WIND.uSway.value = byGust(W.sway, k); WIND.uLean.value.x = dir.x * lean; WIND.uLean.value.y = dir.z * lean;
      tracks.update(hero.at, dt * M.storm.cover.bury * s.full); bed.set(k); creak(dt, k);
    },
  };
}
