// foeSound.js — เสียงทั้งหมดของคนเฝ้าลัง : พูดและโวยวาย ร้องตอนฟาด โดนตี ตาย งัดลัง เท้าเดิน ไม้หลุดมือ และเสียงร้องของเราตอนโดนเขา
// เขามีปากเดียว : ประโยคใหม่ตัดประโยคเก่าเมื่อสำคัญกว่า ไม่งั้นรอจบ · ไม่ตัดสินกติกา อ่านจากเหตุการณ์และ foe.view()
import { CRATE_KIND, FOE_ID } from '../ch1/configFoe.js';
import { COVER } from '../mood/cover.js';
import { MOODS } from '../mood/configMood.js';
import { CRY, FOE_EAR as E, RANT, SAY } from './configFight.js';
import { LAYERS } from './configSounds.js';
import { nearOf, panOf } from './earRules.js';
import { groundAt } from './stepRules.js';

const between = ([a, b]) => a + Math.random() * (b - a);

export function createFoeSound(m) {
  const { S, hero, sound, v } = m, s = m.rules.foe.state, dry = v.mood?.look === MOODS.desert;
  let clock = 0, until = 0, rank = 0, mouth = null, rant = null, next = 0, pry = 0, gone = 0, last = null, turn = -1, opening = false;
  /** เสียงจากตัวเขา */
  const at = (id, loud = 1) => { const k = nearOf(hero.at, s, E) * loud; return k > 0 ? sound.play(id, k, { pan: panOf(hero.at, v.cam.yaw, s, E.soft) }) : null; };
  function voice([id, weight]) {
    if (clock < until && weight <= rank) return;
    mouth?.stop(); mouth = at(id); rank = weight; until = clock + (mouth?.secs ?? 0) + E.gap;
  }
  /** เงียบไปสักพักก็โวยวายขึ้นมาเอง */
  function ranting(mode) {
    const now = RANT.find((r) => r.modes.includes(mode)) ?? null;
    if (now !== rant) { rant = now; next = now ? Math.max(clock, until) + between(now.every) : 0; }
    if (!now || clock < until || clock < next) return;
    voice([now.id, 1]); next = until + between(now.every);
  }
  function feet(now) {
    if (last) gone += Math.hypot(now.x - last.x, now.z - last.z);
    last = { x: now.x, z: now.z };
    const run = now.speed > E.runs ? 1 : 0; if (gone < E.step[run]) return;
    gone = 0; for (const [id, k] of LAYERS[groundAt(S, s, { fall: v.mood ? COVER.uFall.value : 0, dry })]) at(id, E.stepLoud[run] * k);
  }
  function work(now, dt) { if (now.moved !== 'work') { pry = 0.4; return; } if ((pry -= dt) <= 0) { at('pry', E.pryLoud); pry = between(E.pry); } }
  /** เรากำลังงัดเปิดลัง */
  function mine() { const on = hero.busy?.offer?.kind === CRATE_KIND; if (on && !opening) sound.play('pry', 0.9); opening = on; }
  const ON = {
    'foe-say': (e) => SAY[e.key] && voice(SAY[e.key]),
    'foe-swing': () => at('whoosh', 1),
    'foe-hit': () => voice(m.rules.foe.view().hit === 'shot' ? CRY.shot : s.wound?.left > 0 ? CRY.cut : CRY.bruise),
    'foe-end'(e) { if (e.end === 'dead') { voice(CRY.dead); sound.play('fall', nearOf(hero.at, s, E), { delay: 0.55 }); } },
    hurt(e) { if (e.id !== FOE_ID || e.kind === 'braced') return; sound.play(e.kind === 'shove' ? 'shoved' : 'clubbed'); sound.play('myOof', 1, { delay: 0.05 }); },
  };
  return {
    event(e) { ON[e.type]?.(e); },
    dropped: () => at('clubDrop'),
    update(dt, now) {
      clock += dt; mine(); if (s.end) return;
      if (now.turn !== turn) { turn = now.turn; if (now.mode === 'swing') voice(CRY.swing); }
      ranting(now.mode); feet(now); work(now, dt);
    },
  };
}
