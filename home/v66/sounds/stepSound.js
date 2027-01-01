// stepSound.js — เสียงก้าวของตัวเราและกีบม้า : ดังตอนเท้าของตัวละครแตะพื้นจริง ตามพื้นที่เหยียบ · ฝ่าหญ้าสูงมีเสียงใบเสียดสี
import { RULE } from '../config.js';
import { COVER } from '../mood/cover.js';
import { MOODS } from '../mood/configMood.js';
import { BRUSH, CRAWL, HOOF, LAYERS, STEP } from './configSounds.js';
import { beatsIn, createFootfall, groundAt, loudOf } from './stepRules.js';

const FEET = Object.freeze(['LeftFoot', 'RightFoot']);
/** เท้าซ้ายนำเท้าขวาไปข้างหน้าเท่าไร (หน่วยเกม) */
function createFeet(hero) {
  let root = null, feet = [];
  return () => {
    if (root !== hero.root) { root = hero.root; feet = FEET.map((n) => root?.getObjectByName(n)); }
    if (!feet[0] || !feet[1]) return null;
    const [a, b] = feet.map((o) => o.matrixWorld.elements), s = Math.sin(hero.yaw), c = Math.cos(hero.yaw);
    return (a[12] - b[12]) * s + (a[14] - b[14]) * c;
  };
}
export function createStepSound(m) {
  const { S, g, hero, sound } = m, lead = createFeet(hero), foot = createFootfall(), dry = m.v.mood?.look === MOODS.desert;
  let beat = null, left = false, dragged = 0;
  const ground = () => LAYERS[groundAt(S, hero.at, { fall: m.v.mood ? COVER.uFall.value : 0, dry })];
  const tread = (loud) => { for (const [id, k] of ground()) sound.play(id, loud * k); };
  function ride(dt) {
    const now = hero.rideSync, H = now && HOOF[now.gait]; foot.reset();
    if (H && beat?.gait === now.gait) for (let n = beatsIn(H.beats, beat.phase, now.phase); n > 0; n--) { sound.play('hoof', H.loud); tread(H.loud * HOOF.ground); }
    beat = now && { ...now };
  }
  /** คลานหมอบ : ไม่มีเสียงก้าว มีแต่เสื้อผ้าลากพื้นทุกระยะ CRAWL.every */
  function crawl(dt) {
    foot.reset(); beat = null; dragged += hero.speed * dt;
    if (dragged < CRAWL.every) return;
    dragged = 0; sound.play('wear', CRAWL.loud); if (m.rules.covered?.(hero.at)) sound.play('brush', CRAWL.grass);
  }
  function walk(dt) {
    if (hero.prone) return crawl(dt);
    beat = null;
    const d = hero.pace > STEP.still && !hero.sit ? lead() : null;
    if (d === null) { foot.reset(); return; }
    if (!foot.step(d, dt)) return;
    const pace = hero.speed / RULE.walk, low = !!m.ui?.pose.low() && pace <= 1;
    left = !left; tread(loudOf(STEP, pace, low) * (left ? 1 : STEP.other));
    if (m.rules.covered?.(hero.at)) sound.play('brush', loudOf(BRUSH, pace, low));
  }
  return (dt) => { if (g.ride === 'horse') ride(dt); else walk(dt); };
}
