// handPlay.js — ของในมือจากทุกทาง (เลข ล้อเมาส์ วงล้อ คลิกซ้าย ปุ่มใหญ่) : เลือก สลับ และใช้ · ในทุ่งใช้มือของทุ่ง ที่อื่นใช้ g.hand
import { KNIFE } from '../ch1/configCraft.js';
import { HOLD_ANYWHERE } from '../ch1/configEquip.js';
import { ARMS } from '../ch1/configFoe.js';
import { MACHETE, MOW_KIND } from '../ch1/configMow.js';
import { hold, inHand } from '../ch1/equipRules.js';
import { BARE, handOrder, handsOf } from '../ch1/huntRules.js';
import { MELEE, WEAPONS } from '../configWeapons.js';
import { offerAt } from '../rules.js';
import { PLAY_TEXT as T } from './configPlay.js';

const BLADES = Object.freeze([KNIFE, MACHETE]), SPEAR = 'spear';
const mowOffer = ({ g, join, hero }) => { const o = offerAt(g, join.things().filter((t) => t.kind === MOW_KIND), hero.at, hero.yaw, join.table); return o?.stop ? null : o; };
/** แทงหรือฟันลม */
function airCut(m, id) {
  const { clips, tool } = ARMS[id];
  if (m.g.ride || m.shut()) return;
  m.hero.prepareFight();
  if (m.hero.act(clips[0], { onHit: () => m.sound.play('whoosh', 0.6), tool: tool ?? MELEE.grip })) m.hero.busy.fight = true;
}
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
  const throwable = () => !!field && (!!WEAPONS[held()]?.thrown || !!m.guns?.held()), away = () => held() === SPEAR && m.rules.spear.state !== 'ready';
  return {
    list, held, pick, away,
    slot(n) { const id = list()[n]; if (id) pick(id, true); },
    turn(dir) { const all = [null, ...list()], i = Math.max(0, all.indexOf(held())); if (all.length > 1) pick(all[(i + dir + all.length) % all.length]); },
    /** ของที่ถืออยู่ปาหรือพุ่งได้ตอนนี้ */
    throwable,
    /** ปุ่มใหญ่ของมือถือ : ใช้ของในมืออย่างเดียว · มีดยาวฟันหญ้าสูงตรงหน้าได้ · ไม่เก็บไม่เปิดของข้างตัว */
    strike() {
      const id = held(), grass = id === MACHETE && mowOffer(m), man = m.fight?.hot() || (id && m.fight?.close());
      if (hero.busy && !man) return;
      if (man) m.fight.strike(); else if (grass) m.press(grass); else if (BLADES.includes(id)) airCut(m, id); else if (!m.live?.swing?.() && id === SPEAR && field && !away()) airCut(m, id);
    },
    /** คลิกซ้าย : มีดใช้กับของตรงหน้า · อาวุธตีหรือฟัน → true = ใช้แล้ว */
    use() {
      const id = held(), o = m.offer;
      if (BLADES.includes(id)) { if (o?.anim && !o.stop && !m.ui.ask(o)) m.press(o); return true; }
      return !!id && !!m.live?.swing?.();
    },
  };
}
