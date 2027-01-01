// bundleView.js — หน้าเป้ : ตารางหกคูณหก ของที่มัดข้างเป้ ลากสองชิ้นประกบกัน แตะแล้วเลือกว่าจะทำอะไร · รู้จักแค่ DOM กับ bundleRules.js packRules.js
import { itemArt } from '../itemArt.js';
import { MATCH, COIN } from '../ch1/configShop.js';
import { TORCH } from '../ch1/configTorch.js';
import { BUNDLE_TEXT as T } from './configBundle.js';
import { LOOT_TEXT as P, PACK } from './configPack.js';
import { button, el, image } from './dom.js';
import { combine, gearOf, nameOf, usesOf } from './bundleRules.js';
import { gridOf, pieceOf } from './packGrid.js';
import { arrange, insideOf, outsideOf, piecesOf } from './packRules.js';
import { putSlot } from './quickRules.js';
import { quickRow, slotUnder } from './quickView.js';

/** ชิ้นของในหน้าเป้ : แตะ = ดูว่าทำอะไรได้ · ลากไปทับอีกชิ้น = ประกบ */
function cellOf(b, p) {
  const over = (node) => { const c = node?.closest?.('.pg-piece'), slot = slotUnder(node); if (slot) return slot; return c && c.dataset.key !== p.key ? { node: c, key: c.dataset.key } : null; };
  return pieceOf(p, { name: nameOf(p.key), picked: b.s.id === p.key }, { pick: () => b.on.pick(p.key), over, drop: (hit) => (hit.key ? b.on.join(p.key, hit.key) : b.on.slot(hit.slot, p.key)) });
}
/** ตารางในเป้ · ข้างนอก = ของที่มัดข้างเป้ เครื่องมือ และของที่ล้น */
function bagOf(b) {
  const { g } = b.api, { placed, over } = arrange(piecesOf(insideOf(g))), chip = (note) => (p) => el('div', '', cellOf(b, { key: p.key, n: p.n }), note ? el('small', '', note) : null);
  const loose = [...outsideOf(g).map(chip(P.straps)), ...gearOf(g).map(chip('')), ...over.map(chip(P.over))];
  return el('div', 'pb-cloth', gridOf(PACK.w, PACK.h, placed.map((p) => cellOf(b, p))), el('div', 'pg-straps', ...loose));
}
/** บรรทัดของสิ่งที่ทำได้ : ครบ = กดทำ · ไม่ครบ = บอกที่ขาด กดเพื่อจดไว้ */
function makeRow(b, x) {
  const name = x.kind === 'cut' ? x.name : T.make(x.name), row = el('div', x.ok ? 'pb-make' : 'pb-make short');
  const go = button('', () => (x.ok ? b.api.start(x) : b.api.pin(x)), image(itemArt(x.icon)), el('span', '', name, x.ok ? null : el('small', '', `${T.lack} ${x.miss.join(' · ')}`)), x.ok || x.kind === 'cut' ? null : el('i', '', x.pinned ? T.unpin : T.pin));
  go.disabled = !x.ok && x.kind === 'cut'; row.append(go);
  if (x.most > 1) row.append(button('all', () => b.api.start({ ...x, opts: { ...x.opts, n: x.most } }), T.all(x.most)));
  return row;
}
function actionsOf(b, id) {
  const { api } = b, out = [], add = (text, go, off) => { const k = button('', go, text); k.disabled = !!off; out.push(k); };
  if (api.canHold(id)) add(api.held() === id ? T.stow : T.hold, () => { api.hold(id); b.draw(); });
  const food = api.food(id); if (food) add(T.eat, () => { api.eat(id); b.draw(); }, !food.ok);
  if (id === TORCH || id === MATCH) add(api.lit() ? T.douse : T.light, () => { api.torch(); b.draw(); }, !api.lit() && !api.hasTorch());
  if (id === 'map') add(T.unfold, api.map);
  return { out, note: food?.sub ?? T.note[id] ?? '' };
}
function info(b) {
  const { s } = b;
  if (s.choose) return [el('b', '', T.which), el('div', 'pb-rows', ...s.choose.map((x) => makeRow(b, x)))];
  if (s.near) return [el('b', '', T.near), el('div', 'pb-rows', makeRow(b, s.near))];
  if (!s.id) return [el('b', '', b.api.goal() || T.free), el('p', '', b.api.pinned() || T.how), el('small', '', b.api.load())];
  const { out, note } = actionsOf(b, s.id), uses = s.id === COIN ? [] : usesOf(b.api.g, s.id);
  return [el('b', '', nameOf(s.id)), note ? el('small', '', note) : null, out.length ? el('div', 'pb-acts', ...out) : null, el('div', 'pb-rows', ...uses.map((x) => makeRow(b, x)))];
}
/** api = { g, start(รายการ), pin(รายการ), canHold hold held eat food torch lit hasTorch map hasMap me goal pinned load close say } → ตัววาดให้ hud.paint */
export function createBundle(api) {
  const s = { id: null, near: null, choose: null };
  return ({ box }) => {
    Object.assign(s, { id: null, near: null, choose: null });
    const b = { s, api };
    b.on = {
      slot(i, id) { if (putSlot(api.g, i, id)) b.draw(); else api.say(T.noSlot(nameOf(id))); },
      pick(id) { Object.assign(s, { id: s.id === id ? null : id, near: null, choose: null }); b.draw(`[data-key="${id}"]`); },
      join(x, y) {
        const r = combine(api.g, x, y);
        if (!r) { api.say(T.apart(nameOf(x), nameOf(y))); return; }
        if (r.light) { api.torch(); b.draw(); return; }
        if (r.list?.length === 1) { api.start(r.list[0]); return; }
        Object.assign(s, { id: null, near: r.near ?? null, choose: r.list ?? null }); b.draw();
      },
    };
    b.draw = (focus) => {
      const foot = el('div', 'pb-foot', button('pb-strap', api.close, T.tie), button('pb-strap', api.me, T.me), api.hasMap() ? button('pb-strap', api.map, T.unfold) : null);
      const left = el('div', 'pb-left', bagOf(b), foot);
      box.replaceChildren(el('div', 'pb', quickRow(api.g, { picked: () => s.id, pick: b.on.pick, done: () => { s.id = null; b.draw(); }, say: api.say }), left, el('div', 'pb-info', ...info(b).filter(Boolean))));
      if (focus) box.querySelector(focus)?.focus({ preventScroll: true });
    };
    b.draw();
  };
}
