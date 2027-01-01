// shopPart.js — ชิ้นส่วนร้านเจฟ : แผงขาย ซื้อ แลก (แทนแผงแลกของเดิมในตลาด) และจำนวนเหรียญมุมจอทุกแผนที่ · กติกาอยู่ใน shopRules.js
import { ITEM } from '../config.js';
import { TRADE_TEXT } from '../configTown.js';
import { has } from '../bag.js';
import { trade } from '../tradeRules.js';
import { CH1_MATCH, COIN, MATCH, SHOP_KIND, SHOP_PANEL, SHOP_TEXT as T } from './configShop.js';
import { townOf } from './townSpot.js';
import { amounts, buyGuide, buyMatch, canBuyMatch, guideList, sell, sellList, swapList } from './shopRules.js';

const coins = (n) => `${n} ${T.coins}`;
const stack = (list) => Object.entries(list).map(([id, n]) => `${ITEM[id]} ×${n}`).join(' + ');
const need = (name, have, n) => ({ text: `${name} ${Math.min(have, n)}/${n}`, miss: have < n });

function sellRow({ id, price, have, left, max }) {
  const sub = left ? `${T.have} ${have} · ${T.left} ${left}` : T.full;
  return { id, icon: id, label: `${ITEM[id]} · ${T.each} ${coins(price)}`, sub, ok: max > 0 };
}
function amountRow(id, price, max, n) {
  const name = n === max && max > 1 ? T.all : n > 1 ? T.half : T.one;
  return { id: `n${n}`, icon: id, label: `${name} ${n} ${T.piece}`, sub: `${T.get} ${coins(price * n)}`, ok: true, n };
}

/** แผงซ้อนกันด้วยการ์ดเลือกใบเดียวของ hud : หน้าแรก → ขาย → จำนวน · ทำแล้วกลับมาหน้าเดิมพร้อมเลขใหม่ */
function shopPanels({ g, hud, play }) {
  const open = (name, rows, kind) => hud.choose(`${name} · ${coins(g.coins)}`, rows.map(({ go, ...r }) => r), (i) => rows[i].go(), kind);
  const back = (go) => ({ id: 'back', label: T.back, ok: true, go });
  const run = (events, next) => { play(events); next(); };

  function home() {
    const ready = sellList(g).filter((r) => r.max > 0).length;
    open(T.title, [
      { id: 'tip', label: T.tip, sub: T.tipSub, ok: false },
      { id: 'sell', icon: COIN, label: T.sell, sub: `${T.sellSub} ${ready} ${T.kinds}`, ok: true, go: selling },
      { id: 'buy', icon: MATCH, label: T.buy, sub: `${T.buySub} ${coins(CH1_MATCH.price)}`, ok: true, go: buying },
      { id: 'swap', icon: 'rope', label: T.swap, sub: T.swapSub, ok: true, go: swapping },
    ], SHOP_KIND);
  }
  function selling() {
    open(T.sell, [...sellList(g).map((r) => ({ ...sellRow(r), go: () => amount(r) })), back(home)]);
  }
  function amount({ id, price, max }) {
    const rows = amounts(max).map((n) => ({ ...amountRow(id, price, max, n), go: () => run(sell(g, id, n), selling) }));
    open(`${T.one}${ITEM[id]}`, [...rows, back(selling)]);
  }
  function buying() {
    const sub = [need(T.coins, g.coins, CH1_MATCH.price), { text: `${T.uses} ${CH1_MATCH.uses} ${T.times} · ${T.now} ${g.lights} ${T.times}` }];
    const guides = guideList(g).map((r) => ({ id: r.id, icon: r.id, label: `${r.name} · ${coins(r.price)}`, sub: r.own ? T.owned : [need(T.coins, g.coins, r.price), { text: r.why, note: true }], ok: r.ok, go: () => run(buyGuide(g, r.id), buying) }));
    open(T.buy, [{ id: MATCH, icon: MATCH, label: `${T.match} · ${coins(CH1_MATCH.price)}`, sub, ok: canBuyMatch(g), go: () => run(buyMatch(g), buying) }, ...guides, back(home)]);
  }
  function swapping() {
    const rows = swapList(g).map((t) => ({
      icon: Object.keys(t.get)[0], label: `${TRADE_TEXT.get} ${stack(t.get)}`, ok: t.ok,
      sub: Object.entries(t.give).map(([id, n]) => need(`${TRADE_TEXT.give} ${ITEM[id]}`, has(g, id), n)), go: () => run(trade(g, t.i), swapping),
    }));
    open(T.swap, [...rows, back(home)]);
  }
  return { [SHOP_PANEL]: home };
}

export const shopPart = (g, S) => ({
  id: 'shop',
  ...(townOf(S) ? { panels: shopPanels } : {}),
  view: () => import('./coinView.js').then((x) => x.createCoinView(g)),
});
