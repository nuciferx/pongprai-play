// bundleView.js — คลี่ห่อผ้าลงพื้นไม้ : สี่ถุงหนัง กองของ ลากสองชิ้นประกบกัน แตะแล้วเลือกว่าจะทำอะไร · รู้จักแค่ DOM กับ bundleRules.js
import { MATCH, COIN } from '../ch1/configShop.js';
import { TORCH } from '../ch1/configTorch.js';
import { BUNDLE_TEXT as T } from './configBundle.js';
import { button, el, image } from './dom.js';
import { PAGE, POUCHES, combine, nameOf, stacksOf, usesOf } from './bundleRules.js';

const FAR = 8, iconOf = (id) => `icons/${id}.png`;

/** ลากกองของ : เงาตามนิ้ว ปล่อยบนกองอื่น = on.join(a, b) · ไม่ขยับ = on.pick(id) */
function dragCell(cell, id, on) {
  let start = null, ghost = null, over = null;
  const under = (e) => { const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pb-cell'); return c && c !== cell && c.dataset.id !== id ? c : null; };
  const aim = (c) => { if (over === c) return; over?.classList.remove('over'); over = c; over?.classList.add('over'); };
  function drop() { ghost?.remove(); ghost = start = null; cell.classList.remove('drag'); aim(null); }
  cell.addEventListener('pointerdown', (e) => { if (e.button > 0 || start) return; start = [e.clientX, e.clientY]; cell.setPointerCapture(e.pointerId); });
  cell.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (!ghost && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > FAR) { ghost = image(iconOf(id)); ghost.className = 'pb-ghost'; document.body.append(ghost); cell.classList.add('drag'); }
    if (ghost) { ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`; aim(under(e)); }
  });
  cell.addEventListener('pointerup', () => { if (!start) return; const to = over?.dataset.id, was = !!ghost; drop(); if (to) on.join(id, to); else if (!was) on.pick(id); });
  for (const t of ['pointercancel', 'lostpointercapture']) cell.addEventListener(t, drop);
  cell.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) on.pick(id); } });
}
function cellOf(b, { id, n }) {
  const c = el('button', 'pb-cell', image(iconOf(id)), el('span', '', nameOf(id), n ? el('small', '', `× ${n}`) : null));
  c.type = 'button'; c.dataset.id = id; c.setAttribute('aria-pressed', String(b.s.id === id)); dragCell(c, id, b.on);
  return c;
}
/** บรรทัดของสิ่งที่ทำได้ : ครบ = กดทำ · ไม่ครบ = บอกที่ขาด กดเพื่อจดไว้ */
function makeRow(b, x) {
  const name = x.kind === 'cut' ? x.name : T.make(x.name), row = el('div', x.ok ? 'pb-make' : 'pb-make short');
  const go = button('', () => (x.ok ? b.api.start(x) : b.api.pin(x)), image(`icons/${x.icon}.png`), el('span', '', name, x.ok ? null : el('small', '', `${T.lack} ${x.miss.join(' · ')}`)), x.ok || x.kind === 'cut' ? null : el('i', '', x.pinned ? T.unpin : T.pin));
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
function tabs(b) {
  return el('div', 'pb-tabs', ...POUCHES.map((name, i) => { const t = button('pb-tab', () => { Object.assign(b.s, { pouch: i, page: 0, id: null, near: null, choose: null }); b.draw(); }, name); t.setAttribute('aria-pressed', String(b.s.pouch === i)); return t; }));
}
function pager(b, pages) {
  if (pages < 2) return null;
  const go = (d) => () => { b.s.page = (b.s.page + d + pages) % pages; b.draw(); };
  const less = button('', go(-1), '◀'), more = button('', go(1), '▶'); less.setAttribute('aria-label', T.prev); more.setAttribute('aria-label', T.next);
  return el('div', 'pb-pages', less, el('span', '', `${b.s.page + 1} / ${pages}`), more);
}
/** api = { g, start(รายการ), pin(รายการ), canHold hold held eat food torch lit hasTorch map hasMap me goal pinned load close say } → ตัววาดให้ hud.paint */
export function createBundle(api) {
  const s = { pouch: 0, page: 0, id: null, near: null, choose: null };
  return ({ box }) => {
    Object.assign(s, { page: 0, id: null, near: null, choose: null });
    if (!stacksOf(api.g, s.pouch).length) s.pouch = Math.max(0, POUCHES.findIndex((_, i) => stacksOf(api.g, i).length));
    const b = { s, api };
    b.on = {
      pick(id) { Object.assign(s, { id: s.id === id ? null : id, near: null, choose: null }); b.draw(`[data-id="${id}"]`); },
      join(x, y) {
        const r = combine(api.g, x, y);
        if (!r) { api.say(T.apart(nameOf(x), nameOf(y))); return; }
        if (r.light) { api.torch(); b.draw(); return; }
        if (r.list?.length === 1) { api.start(r.list[0]); return; }
        Object.assign(s, { id: null, near: r.near ?? null, choose: r.list ?? null }); b.draw();
      },
    };
    b.draw = (focus) => {
      const all = stacksOf(api.g, s.pouch), pages = Math.max(1, Math.ceil(all.length / PAGE)); s.page = Math.min(s.page, pages - 1);
      const cells = all.slice(s.page * PAGE, (s.page + 1) * PAGE).map((x) => cellOf(b, x));
      const foot = el('div', 'pb-foot', button('pb-strap', api.close, T.tie), button('pb-strap', api.me, T.me), pager(b, pages), api.hasMap() ? button('pb-strap', api.map, T.unfold) : null);
      const left = el('div', 'pb-left', tabs(b), el('div', 'pb-cloth', el('div', 'pb-grid', ...(cells.length ? cells : [el('p', 'pb-none', T.none)]))), foot);
      box.replaceChildren(el('div', 'pb', left, el('div', 'pb-info', ...info(b).filter(Boolean))));
      if (focus) box.querySelector(focus)?.focus({ preventScroll: true });
    };
    b.draw();
  };
}
