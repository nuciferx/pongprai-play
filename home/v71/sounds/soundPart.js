// soundPart.js — ชิ้นส่วนเสียงของบทที่ 1 : ก้าวเท้า กีบม้า ฝ่าหญ้า เป้ เสื้อผ้า ของในมือ และจิ้งหรีดกลางคืน · ไม่มีกติกาเกม
export const soundPart = () => ({
  id: 'sound',
  view: (m) => import('./soundView.js').then((v) => v.createSoundView(m)),
});
