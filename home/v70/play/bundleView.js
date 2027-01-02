// bundleView.js — แถบล่างของหน้าเป้ : ชิ้นที่เลือกคืออะไร ทำอะไรกับมันได้ และใช้ทำของอะไรได้บ้าง · รู้จักแค่ DOM กับ bundleRules.js
import { COIN, MATCH } from '../ch1/configShop.js';
import { TORCH } from '../ch1/configTorch.js';
import { lootKg, lootName, useOf } from '../ch1/lootRules.js';
import { ITEM } from '../config.js';
import { itemArt } from '../itemArt.js';
import { nameOf, usesOf } from './bundleRules.js';
import { BUNDLE_TEXT as T } from './configBundle.js';
import { LOOT_TEXT as P } from './configPack.js';
import { button, el, image } from './dom.js';
import { keyButton } from './pageView.js';

const USES = 4;   // ของที่ทำได้ขึ้นไม่เกินนี้ ที่เหลือดูในหน้าทำของ

/** v = หน้าเป้ (lootView.js) → { bar(), main(), use() } · main / use = คีย์ F และ E กับของในเป้ */
export function createInfo(v) {
  const { s, g, api } = v, has = (key) => key in ITEM || key === MATCH;
  const again = (go) => { go(); v.draw(); };
  const hold = () => api.canHold(s.key) && again(() => api.hold(s.key));
  const torchy = () => s.key === TORCH || s.key === MATCH;
  function use() {
    if (torchy()) { if (api.lit() || api.hasTorch()) again(api.torch); } else if (s.key === 'map') api.pages().map?.(); else if (api.food(s.key)?.ok) again(() => api.eat(s.key));
  }
  function groundActs() {
    const can = useOf(g, s.key);
    return [keyButton(P.take, 'F', v.on.take, { cls: 'go' }), can ? keyButton(can.label, 'E', v.on.use, { off: !can.ok }) : null];
  }
  function packActs() {
    const food = api.food(s.key);
    return [
      api.canHold(s.key) ? keyButton(api.held() === s.key ? T.stow : T.hold, 'F', hold, { cls: 'go' }) : null,
      food ? keyButton(T.eat, 'E', use, { off: !food.ok }) : null,
      torchy() ? keyButton(api.lit() ? T.douse : T.light, 'E', use, { off: !api.lit() && !api.hasTorch() }) : null,
      s.key === 'map' ? keyButton(T.unfold, 'E', use) : null,
      has(s.key) ? keyButton(P.put, 'G', v.on.put) : null,
    ];
  }
  /** รายการของทำได้ : ครบ = มีขีดเขียว · กดแล้วไปหน้าทำของที่สูตรนั้น */
  const makeChip = (x) => { const b = button(x.ok ? 'pk-use ready' : 'pk-use', () => api.craft(x.id), image(itemArt(x.icon)), el('span', '', x.name)); b.title = x.ok ? T.make(x.name) : `${T.lack} ${x.miss.join(' · ')}`; return b; };
  /** ลากสองชิ้นมาประกบ : ให้เลือกว่าจะทำอะไร */
  function choices() {
    const ready = s.choose.some((x) => x.ok);
    const rows = s.choose.map((x) => (x.ok ? keyButton(x.kind === 'cut' ? x.name : T.make(x.name), '', () => api.start(x), { cls: 'go' }) : keyButton(x.pinned ? T.unpin : T.pin, '', () => again(() => api.pin(x)))));
    const text = ready ? T.which : T.near, note = ready ? '' : `${s.choose[0].name} · ${T.lack} ${s.choose[0].miss.join(' · ')}`;
    return [image(itemArt(s.choose[0].icon)), el('div', 'pk-text', el('b', '', text), el('small', 'why', note)), el('div', 'pk-acts', ...rows)];
  }
  function chosen() {
    const own = !s.pile, name = has(s.key) || s.key.includes(':') ? lootName(s.key) : nameOf(s.key), kg = has(s.key) ? lootKg(s.key, s.n || 1) : 0;
    const why = s.why || (own ? api.food(s.key)?.sub : useOf(g, s.key)?.why), note = [why, own ? T.note[s.key] : '', kg ? P.kg(kg) : ''].filter(Boolean).join(' · ');
    const uses = s.key === COIN ? [] : usesOf(g, s.key).slice(0, USES);
    return [
      image(itemArt(s.key)), el('div', 'pk-text', el('b', '', `${name}${s.n > 1 ? ` × ${s.n}` : ''}`), el('small', s.why ? 'why' : '', note)),
      uses.length ? el('div', 'pk-uses', el('small', '', T.makes), ...uses.map(makeChip)) : null,
      el('div', 'pk-acts', ...(own ? packActs() : groundActs()), s.w !== s.h && s.x !== undefined ? keyButton(P.turn, 'R', v.on.turn) : null),
    ];
  }
  const idle = () => [el('div', 'pk-text', el('b', '', api.goal() || T.free), el('small', '', s.why || api.pinned() || T.how))];
  return {
    main: hold, use,
    bar() {
      const body = s.choose ? choices() : s.key ? chosen() : idle(), some = v.goods().length > 0;
      return el('footer', 'pk-bar', ...body, el('div', 'pk-acts pk-more', some ? keyButton(P.all, 'A', v.on.all) : null, keyButton(P.tidy, '', v.on.tidy)));
    },
  };
}
