// ringPart.js — ชิ้นส่วนวงเวลา : ขึ้นข้างตัวเราระหว่างงานยาวทุกงาน ไม่ผูกกับงานใดงานหนึ่ง (เงื่อนไขอยู่ใน ringRules.js)
export const ringPart = () => ({ id: 'ring', view: (m) => import('./ringView.js').then((x) => x.createRingView(m)) });
