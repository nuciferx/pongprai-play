// coinView.js — จำนวนเหรียญในกรอบมุมจอ (#coins ใน index.html) · เกมเดิมไม่สร้างตัวนี้ จึงซ่อนอยู่เสมอ · อ่าน g อย่างเดียว
export function createCoinView(g) {
  const box = document.getElementById('coins'), count = document.getElementById('coins-n');
  let shown = null;
  const update = () => { if (g.coins !== shown) { shown = g.coins; count.textContent = String(shown); } };
  update(); box.hidden = false;
  return { update };
}
