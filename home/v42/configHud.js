// configHud.js — ค่าคงที่ของหน้าจอเล่น : สถานะแบบย่อบนจอเล็ก เมนูย่อย และช่องของในมือ · ไม่มีตรรกะ
/** สถานะแบบย่อ : ลำดับช่อง · ช่องที่มีเฉพาะบทที่ 1 · คำบอกเมื่อค่าใกล้หมด (ขึ้นในแผ่นรายละเอียด · น้ำหนักเกินบอกในบรรทัดน้ำหนักอยู่แล้ว) */
export const STAT = Object.freeze({
  ids: Object.freeze(['food', 'energy', 'warm', 'wake', 'kg']), body: Object.freeze(['warm', 'wake']), load: 'kg',
  name: Object.freeze({ food: 'อิ่ม', energy: 'แรง', warm: 'อุ่น', wake: 'ตื่น', kg: 'น้ำหนักที่แบก' }),
  low: Object.freeze({
    food: 'หิว แรงเต็มได้ไม่ถึงเดิม หาอะไรกิน', energy: 'แรงใกล้หมด หยุดหรือนั่งพักให้แรงขึ้น', warm: 'หนาว เข้าใกล้ไฟ',
    wake: 'ง่วงมาก หาที่นอนก่อนจะหลับไปเอง',
  }),
  open: 'open', over: '▼', title: 'แตะเพื่อดูรายละเอียด',
});
/** ช่องของในมือ : จำนวนช่องคงที่ · กดค้างกี่มิลลิวินาทีจึงขึ้นชื่อ · รูปของแต่ละชิ้น (อ้างจากที่อยู่ของไฟล์นี้ เพราะบนเว็บหน้าเกมอยู่คนละโฟลเดอร์) */
export const HAND_HUD = Object.freeze({
  id: 'hands', tip: 'hand-tip', slots: 6, hold: 350, label: 'ของในมือ', key: (i) => `Digit${i + 1}`, icon: (id) => new URL(`./ui/hudicon/${id}.png`, import.meta.url).href,
});
