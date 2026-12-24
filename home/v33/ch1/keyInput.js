// keyInput.js — ต่อคีย์บอร์ดของบทที่ 1 เข้ากับเมนูและงานวาง · ป้ายวิธีเล่นบนคอม · ไม่แก้สถานะเกม
import { DO, LEGEND, LET } from './configKeys.js';
import { keyAction } from './keyRules.js';

function addLegend() {
  const box = document.createElement('div'); box.id = LEGEND.id;
  for (const [key, text] of LEGEND.rows) { const k = document.createElement('kbd'), row = document.createElement('span'); k.textContent = key; row.append(k, text); box.append(row); }
  document.getElementById('run').after(box);
}
/** m = เวทีของ siteMain.js · eat() = ทางเดียวกับปุ่มกิน → { shut() = เมนูเปิด จอมืด หรือกำลังเดินทาง, key(e) → true = จัดการแล้ว ห้ามทำต่อ } */
export function createKeys(m, eat) {
  const { hud } = m;
  const run = {
    [DO.bag]: () => hud.openBag(), [DO.craft]: () => m.craft?.toggle(), [DO.eat]: eat, [DO.rest]: () => m.rest?.(),
    [DO.turn]: () => m.place?.turn(), [DO.close]: () => hud.closeCard(), [DO.stop]: () => m.place?.cancel() || m.craft?.stop(),
  };
  const state = () => ({ leaving: m.leaving, covered: hud.covered(), card: hud.card(), inCard: !!document.activeElement?.closest('.card'), placing: !!m.place?.active() });
  addLegend();
  return {
    shut: () => m.leaving || hud.covered(),
    key(e) {
      const go = keyAction(e, state());
      if (go === LET.free) return false;
      if (go !== LET.browser) e.preventDefault();
      run[go]?.();
      return true;
    },
  };
}
