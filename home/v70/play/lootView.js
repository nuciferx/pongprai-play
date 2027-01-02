// lootView.js — หน้าเป้ : ซ้าย = ของบนพื้นที่เอื้อมถึง · ขวา = ในเป้ · ลากข้ามฝั่งได้ วางช่องไหนก็ได้ หมุนได้ · กติกาอยู่ใน ch1/lootRules.js
// เปิดด้วย Tab หรือกด F ที่กองของ · ของชิ้นเดียวที่ใส่เป้ลงเข้าเป้เลยไม่ต้องเปิดหน้า
import { BAG_CARD, LOOT_KEYS } from '../ch1/configKeys.js';
import { lootName, putBack, takeAll, takeLoot, useLoot } from '../ch1/lootRules.js';
import { nearPiles, standOf } from '../ch1/reachRules.js';
import { ITEM } from '../config.js';
import { MATCH } from '../ch1/configShop.js';
import { combine, gearOf, nameOf } from './bundleRules.js';
import { createInfo } from './bundleView.js';
import { BUNDLE_TEXT as B } from './configBundle.js';
import { GROUND, LOOT_TEXT as T, PACK } from './configPack.js';
import { el } from './dom.js';
import { gridOf, pieceOf, spotIn } from './packGrid.js';
import { goesInPack, groundBox, outsideOf, packBox, shapeOf } from './packRules.js';
import { page } from './pageView.js';
import { putSlot } from './quickRules.js';
import { quickRow, slotUnder } from './quickView.js';

const SPARE = 6;   // พื้นมีแถวว่างให้วางเพิ่มจนถึงแถวนี้
const label = (key) => (key in ITEM || key.includes(':') || key === MATCH ? lootName(key) : nameOf(key));
/** วางลงพื้นได้ (ของติดตัวกับเหรียญวางไม่ได้) */
const loose = (key) => key in ITEM || key === MATCH;
const isPicked = (s, pile, p) => s.pile === pile && s.key === p.key && s.x === p.x && s.y === p.y;

/* ---------- ลาก ---------- */
/** ปล่อยบนของอีกชิ้นในเป้ที่ทำอะไรด้วยกันได้ */
function pairOver(v, pile, p, node) {
  const c = node?.closest?.('[data-side=pack] .pg-piece'), other = c?.dataset.key;
  return pile === null && other && other !== p.key && combine(v.g, p.key, other) ? { node: c, key: other } : null;
}
/** ลากชิ้น p (pile = กองบนพื้นที่ชิ้นนี้อยู่ | null = ในเป้) → ผลของการปล่อยตรงนี้ | null */
function overOf(v, pile, p) {
  return (node, at) => {
    const own = pile === null && (slotUnder(node) ?? pairOver(v, pile, p, node)); if (own) return own;
    const zone = node?.closest?.('[data-side]'); if (!zone) return null;
    const to = zone.dataset.side === 'pack' ? null : v.s.piles[zone.dataset.pile], spot = spotIn(node, at);
    if (to !== pile && ((to && pile) || (to && !loose(p.key)))) return null;
    if (!to && !goesInPack(p.key)) return pile ? { node: zone, to } : null;
    if (!spot) return to === pile ? null : { node: zone, to };
    const from = to === pile && p.x !== undefined ? p : null, list = (to ?? v.pack).box.lay({ key: p.key, n: p.n, x: spot.x, y: spot.y, w: spot.w, h: spot.h }, from);
    return { spot, to, list, ok: !!list };
  };
}
const piece = (v, pile, p) => pieceOf(p, { name: label(p.key), picked: isPicked(v.s, pile, p) }, { pick: () => v.on.tap(pile, p), over: overOf(v, pile, p), drop: (hit) => v.on.drop(pile, p, hit) });

/* ---------- สองฝั่ง ---------- */
function pileBox(v, pile, i) {
  const list = pile.box.all().placed, used = Math.max(0, ...list.map((p) => p.y + p.h)), rows = Math.max(GROUND.least, used, Math.min(SPARE, used + 1));
  const box = el('div', 'pk-pile', el('h3', '', pile.d.name ?? (list.length ? T.ground : T.bare)), gridOf(GROUND.w, rows, list.map((p) => piece(v, pile, p))));
  box.dataset.side = 'ground'; box.dataset.pile = i;
  return box;
}
function packSide(v) {
  const { g } = v, { placed, over } = v.pack.box.all(), size = (key) => { const [w, h] = shapeOf(key); return { w, h }; };
  const out = [...outsideOf(g).map((p) => ({ ...p, ...size(p.key), note: T.straps })), ...over.map((p) => ({ ...p, note: T.over })), ...gearOf(g)];
  const straps = el('div', 'pg-straps', ...out.map((p) => el('div', '', piece(v, null, p), p.note ? el('small', '', p.note) : null)));
  const box = el('section', 'pk-side pk-pack', el('h3', '', T.pack, el('small', '', v.api.load())), gridOf(PACK.w, PACK.h, placed.map((p) => piece(v, null, p))), out.length ? straps : null);
  box.dataset.side = 'pack';
  return box;
}

/* ---------- การกระทำ : ปุ่ม คีย์ และลาก ลงที่เดียวกัน ---------- */
function choosing(v) {
  const { s } = v;
  v.pick = (pile, p) => Object.assign(s, { pile, key: p?.key ?? null, n: p?.n ?? 0, x: p?.x, y: p?.y, w: p?.w, h: p?.h, choose: null, why: '' });
  v.goods = () => s.piles.flatMap((pile) => pile.box.all().placed.map((p) => ({ pile, p })));
  v.next = () => { const [first] = v.goods(); if (first) v.pick(first.pile, first.p); else v.pick(null, null); };
  v.tell = (text) => { s.why = text; v.draw(); };
  /** กองที่เอื้อมถึงตอนนี้ · ไม่มีเลย = พื้นว่างให้วางของลง */
  v.look = (front) => {
    const list = nearPiles(v.g).sort((a, b) => (b === front) - (a === front)), bare = { ...standOf(v.g), day: v.g.day, bag: {}, keep: true };
    s.piles = (list.length ? list : [bare]).map((d) => s.piles.find((x) => x.d === d) ?? { d, box: groundBox(d) });
  };
}
function moving(v) {
  const { s, g, api } = v, boxOf = (pile) => (pile ?? v.pack).box;
  /** หลังย้ายของ : บันทึก เล่นเสียง แล้ววาดใหม่ · เปิดมาจากกองและกองหมดแล้ว = ปิดเอง */
  function done(r, stay) {
    if (r.events.length) api.play(r.events);
    v.look();
    if (s.auto && !v.goods().length) { api.close(); return; }
    if (r.n && !stay) v.next();
    s.why = r.why ?? ''; v.draw();
  }
  /** ย้ายออกจากตาราง : กองที่เลือกหายไปจากช่องของมันเอง · ย้ายไม่ครบ = ที่เหลืออยู่ช่องเดิม */
  function away(pile, p, go, stay) {
    const box = boxOf(pile), was = box.all().placed;
    if (p.x !== undefined) box.less(p);
    const r = go(); if (r.n < p.n) box.set(was);
    done(r, stay);
  }
  const take = (pile, p) => away(pile, p, () => takeLoot(g, pile.d, p.key, p.n));
  const put = (p, pile = s.piles[0]) => { s.auto = false; away(null, p, () => putBack(g, pile.d, p.key, p.n)); };
  const open = () => api.shown() && s.key;
  return {
    done,
    /** แตะ = เลือก · แตะของบนพื้นที่เลือกอยู่แล้วอีกที = เก็บ */
    tap(pile, p) { if (isPicked(s, pile, p)) { if (pile) { take(pile, p); return; } v.pick(null, null); } else v.pick(pile, p); v.draw(); },
    drop(pile, p, hit) {
      if (hit.slot !== undefined) { if (putSlot(g, hit.slot, p.key)) v.draw(); else v.tell(B.noSlot(label(p.key))); return; }
      if (hit.key) { v.on.join(p.key, hit.key); return; }
      if (hit.list) boxOf(hit.to).set(hit.list);
      if (pile !== hit.to) { if (pile) take(pile, p); else put(p, hit.to); return; }
      v.pick(pile, hit.list.find((q) => q.key === p.key && q.x === hit.spot.x && q.y === hit.spot.y) ?? null); v.draw();
    },
    join(a, b) {
      const r = combine(g, a, b); if (r?.light) { api.torch(); v.draw(); return; }
      v.pick(null, null); s.choose = r?.list ?? (r?.near ? [r.near] : null); v.draw();
    },
    take() { if (open() && s.pile) take(s.pile, s); else if (open()) v.info.main(); },
    put() { if (open() && !s.pile && loose(s.key)) put(s); },
    use() { if (open() && s.pile) done(useLoot(g, s.pile.d, s.key)); else if (open()) v.info.use(); },
    turn() {
      if (!open() || s.x === undefined || s.w === s.h) return;
      const at = boxOf(s.pile).turn(s); if (at) v.pick(s.pile, at); else s.why = T.noTurn; v.draw();
    },
    all() { const all = { n: 0, why: null, events: [] }; for (const { d } of [...s.piles]) { const r = takeAll(g, d); all.n += r.n; all.why = r.why ?? all.why; all.events.push(...r.events); } done(all); },
    tidy() { v.pack.box.tidy(); for (const x of s.piles) x.box.tidy(); v.pick(null, null); v.draw(); },
  };
}
const ARROWS = Object.freeze({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 });
function onKey(v, e) {
  if (!v.api.shown() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.timeStamp <= v.s.since) return;   // since : คีย์ที่กดเปิดหน้านี้ไม่นับเป็นกดเก็บ
  const dir = ARROWS[e.code], go = LOOT_KEYS[e.code];
  if (go) v.on[go]();
  if (!dir) return;
  e.preventDefault(); const list = v.goods(), i = list.findIndex(({ pile, p }) => isPicked(v.s, pile, p)), to = list[(i + dir + list.length) % list.length];
  if (to) { v.pick(to.pile, to.p); v.draw(); }
}

/** api = { g, hud, pages, close, shown, play, load, torch, craft(id), start(รายการ), pin(รายการ), canHold held hold food eat lit hasTorch map goal pinned } → { draw ให้ hud.paint, open(กอง | null), got(กอง, ของที่เพิ่งได้) } */
export function createLoot(api) {
  const { g } = api, s = { piles: [], pile: null, key: null, n: 0, choose: null, why: '', auto: false, since: 0 }, v = { s, g, api, pack: { box: packBox(g) } };
  let box = null, front = null;
  choosing(v); v.on = moving(v); v.info = createInfo(v);
  v.draw = () => {
    const at = box.querySelector('.pk-ground')?.scrollTop ?? 0, ground = el('section', 'pk-side pk-ground', ...s.piles.map((pile, i) => pileBox(v, pile, i)));
    const quick = quickRow(g, { picked: () => (s.pile ? null : s.key), pick: (id) => { v.pick(null, { key: id }); v.draw(); }, done: () => { v.pick(null, null); v.draw(); }, say: v.tell });
    box.replaceChildren(page(BAG_CARD, api.pages(), api.close, quick, ground, packSide(v), v.info.bar())); ground.scrollTop = at;
  };
  addEventListener('keydown', (e) => onKey(v, e));
  const open = (d) => { front = d; s.auto = !!d; api.hud.openBag(); };
  return {
    open,
    draw(ctx) {
      box = ctx.box; s.since = performance.now(); v.look(front); if (!front) s.auto = false;
      front = null; if (s.auto) v.next(); else v.pick(null, null);
      v.draw();
    },
    /** ของที่เพิ่งได้ got ลงกอง d แล้ว : อย่างเดียวและใส่เป้ลงหมด = เข้าเป้เลย · นอกนั้นเปิดหน้าให้เลือก */
    got(d, got) {
      const [key, ...more] = Object.keys(got);
      if (key && !more.length) { const r = takeLoot(g, d, key, got[key]); if (r.events.length) api.play(r.events); if (!r.why) return; }
      open(d);
    },
  };
}
