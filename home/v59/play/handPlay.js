// handPlay.js — ของในมือจากทุกทาง (เลข ล้อเมาส์ วงล้อ คลิกซ้าย) : เลือก สลับ และใช้ · ในทุ่งใช้มือของทุ่ง ที่อื่นใช้ g.hand
import { KNIFE } from '../ch1/configCraft.js';
import { HOLD_ANYWHERE } from '../ch1/configEquip.js';
import { MACHETE } from '../ch1/configMow.js';
import { hold, inHand } from '../ch1/equipRules.js';
import { BARE, handOrder, handsOf } from '../ch1/huntRules.js';
import { WEAPONS } from '../configWeapons.js';
import { PLAY_TEXT as T } from './configPlay.js';

const BLADES = Object.freeze([KNIFE, MACHETE]);
export function createHand(m) {
  const { g, hero, hud } = m, field = m.live?.hands ?? null;
  const list = () => { const own = handsOf(g); return handOrder(g).filter((id) => own.includes(id) && (field || HOLD_ANYWHERE.includes(id))); };
  const held = () => (field ? field.held() : inHand(g));
  /** id = null วางมือ · เลือกอันเดิมซ้ำ = เก็บ */
  function pick(id, again = false) {
    const want = again && id === held() ? null : id;
    if (hero.busy) { hud.say(T.busy); return false; }
    if (want === held()) return true;
    const ok = field ? field.pick(want ?? BARE) : hold(g, null, want);
    if (ok) m.sound.play('clank');
    return ok;
  }
  return {
    list, held, pick,
    slot(n) { const id = list()[n]; if (id) pick(id, true); },
    turn(dir) { const all = [null, ...list()], i = Math.max(0, all.indexOf(held())); if (all.length > 1) pick(all[(i + dir + all.length) % all.length]); },
    /** ของที่ถืออยู่ปาหรือพุ่งได้ตอนนี้ */
    throwable: () => !!field && (!!WEAPONS[held()]?.thrown || !!m.guns?.held()),
    /** คลิกซ้าย : มีดใช้กับของตรงหน้า · อาวุธตีหรือฟัน → true = ใช้แล้ว */
    use() {
      const id = held(), o = m.offer;
      if (BLADES.includes(id)) { if (o?.anim && !o.stop && !m.ui.ask(o)) m.press(o); return true; }
      return !!id && !!m.live?.swing?.();
    },
  };
}
