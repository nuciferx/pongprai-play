// trendRules.js — แนวโน้มของหลอดร่างกาย (ลูกศร ▲▼) จากอัตราเปลี่ยนต่อชั่วโมงเกม · ย้ายมาจาก pp3 vitalsTrend.ts · ตรรกะล้วน
// เกลี่ยอัตราด้วยค่าเฉลี่ยเลขชี้กำลัง + ขอบสองชั้นกันลูกศรกะพริบ · ข้ามเวลา (นอน) = เริ่มนับใหม่

/** ระดับขนาด 0–2 จากของเดิม last : ขึ้นเมื่อถึงเกณฑ์ ลงเมื่อต่ำกว่าเกณฑ์ × keep */
function magnitude(abs, last, p) {
  const marks = [p.steady, p.fast];
  let mag = last;
  while (mag < 2 && abs >= marks[mag]) mag++;
  while (mag > 0 && abs < marks[mag - 1] * p.keep) mag--;
  return mag;
}
/** params = { [id]: { steady, fast, smooth, keep, gap } } → { update(id, ค่า, ชั่วโมงเกมสะสม) → -2..2, reset() } */
export function createTrend(params) {
  const cells = new Map();
  return {
    reset: () => cells.clear(),
    update(id, value, hours) {
      const p = params[id], c = cells.get(id), dh = c ? hours - c.at : 0;
      if (c && dh === 0) return Math.sign(c.rate ?? 0) * c.mag || 0;
      if (!c || dh < 0 || dh > p.gap) { cells.set(id, { value, at: hours, rate: null, mag: 0 }); return 0; }
      const raw = Math.max(-p.fast * 2, Math.min(p.fast * 2, (value - c.value) / dh)), k = 1 - Math.exp(-dh / p.smooth);
      c.rate = c.rate === null ? raw : c.rate + k * (raw - c.rate);
      c.value = value; c.at = hours; c.mag = magnitude(Math.abs(c.rate), c.mag, p);
      return Math.sign(c.rate) * c.mag || 0;
    },
  };
}
