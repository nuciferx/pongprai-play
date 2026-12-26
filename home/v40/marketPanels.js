// marketPanels.js — แผงในตลาด Ravenmouth : ร้านเจฟแลกของ · บอร์ดงาน · ใช้การ์ดเลือกของ hud (แบบโต๊ะช่าง) · ตรรกะอยู่ที่ tradeRules.js boardRules.js
// SITE.panels({ g, hud, play }) → { trade(), board() } · siteMain.js เรียกตามเหตุการณ์ { type: 'panel', panel } · play(events) = เล่นเหตุการณ์ที่ตัวเรายืนอยู่
import { ITEM } from './config.js';
import { BOARD, TRADE_TEXT } from './configTown.js';
import { jobOf, boardNeed, canSubmit, submit } from './boardRules.js';
import { tradeList, trade } from './tradeRules.js';
import { has } from './bag.js';

const T = BOARD.text;
const stack = (list) => Object.entries(list).map(([id, n]) => `${ITEM[id]} ×${n}`).join(' + ');
/** บรรทัดของที่ต้องใช้ : "ถั่ว 3/4" (ขาด = miss ขึ้นสีแดง) */
const need = (prefix, id, n, g) => ({ text: `${prefix}${ITEM[id]} ${Math.min(has(g, id), n)}/${n}`, miss: has(g, id) < n });

export function marketPanels({ g, hud, play }) {
  function openTrade() {
    const rows = tradeList(g).map((t) => ({
      icon: Object.keys(t.get)[0], label: `${TRADE_TEXT.get} ${stack(t.get)}`,
      sub: Object.entries(t.give).map(([id, n]) => need(`${TRADE_TEXT.give} `, id, n, g)), ok: t.ok,
    }));
    hud.choose(TRADE_TEXT.title, rows, (i) => { play(trade(g, i)); openTrade(); });
  }
  function openBoard() {
    const job = jobOf(g), total = BOARD.jobs.length;
    if (!job) return hud.choose(T.title, [{ label: T.allDone, sub: T.allDoneSub, ok: false }], () => {});
    const rows = [
      { label: job.title, sub: job.board, ok: false },
      { label: T.submit, sub: boardNeed(g).map((x) => need('', x.id, x.n, g)), ok: canSubmit(g) },
    ];
    hud.choose(`${T.title} · ${g.board.step + 1}/${total}`, rows, (i) => { if (i === 1) play(submit(g)); });
  }
  return { trade: openTrade, board: openBoard };
}
