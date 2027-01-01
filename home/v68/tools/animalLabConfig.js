// ค่าคงที่ของหน้าแล็บสัตว์ (animalLab.js) : ป้ายปุ่ม หุ่นคนเทียบ วงเดิน
export const LAB_ANIMALS = Object.freeze({
  kinds: Object.freeze({ cow: 'วัว', horse: 'ม้า' }),
  coats: Object.freeze({ a: 'สี A', b: 'สี B' }),
  acts: Object.freeze({ idle: 'ยืน', graze: 'กินหญ้า', walk: 'เดินอยู่กับที่', loop: 'เดินวน' }),
  person: Object.freeze({ h: 0.805, r: 0.13, x: -2.4 }),          // คนสูง 0.805 หน่วยเกม
  loop: Object.freeze([[0, -1.5], [1.1, -1.1], [1.5, 0], [1.1, 1.1], [0, 1.5], [-1.1, 1.1], [-1.5, 0], [-1.1, -1.1]]),
  eye: 0.5,
});
