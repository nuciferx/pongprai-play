// carryPart.js — ชิ้นส่วนของที่หิ้วให้เห็น : มีกระต่ายทั้งตัวในกระเป๋า = เห็นห้อยข้างตัว ทุกแผนที่ในบทที่ 1
export const carryPart = () => ({ id: 'carry', view: (m) => import('./carryView.js').then((x) => x.createCarryView(m)) });
