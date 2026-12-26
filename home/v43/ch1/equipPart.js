// equipPart.js — ชิ้นส่วนหน้าตัวเรากับกระเป๋า (ปุ่มกระเป๋า / Tab) และของที่ถือค้างไว้ในมือทุกแผนที่
export const equipPart = () => ({ id: 'equip', view: (m) => import('./equipView.js').then((x) => x.createEquipView(m)) });
