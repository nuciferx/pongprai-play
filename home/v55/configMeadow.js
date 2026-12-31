// configMeadow.js — ทุ่งหญ้าและต้นไม้เสริมของแผนที่ใหญ่ : หย่อมพง สีพื้นไกล และการปลูกต้นไม้กลางทุ่ง ข้างทาง ชายป่า ริมน้ำ · หน่วยเกม (1 ม. = 0.46)
const f = Object.freeze;
/** หย่อมพงสูง : wave = ความถี่ [หย่อมใหญ่, ขอบหยัก] · ragged = น้ำหนักขอบหยัก · patch = [เริ่มเป็นพง, เป็นพงเต็ม] · texel = ความละเอียดแผนที่หย่อม */
export const VALLEY_MEADOW = f({ seed: 37, wave: f([0.17, 0.8]), ragged: 0.24, patch: f([0.58, 0.63]), texel: 0.62 });
/** พื้น : tall = สีใต้พงสูง (ชุดเดียวกับทุ่งล่าสัตว์) · near far = น้ำหนักสีพงใกล้และไกล · from = ระยะที่เปลี่ยนจากพื้นใกล้เป็นลายหญ้าไกล · lush = สีหญ้าที่บังพื้นเมื่อมองไกล · veil = น้ำหนัก · grain = ขนาดลายไกล [ใหญ่, เล็ก] */
export const VALLEY_FLOOR = f({ tall: '#3F5A24', near: 0.55, far: 0.72, from: f([20, 75]), lush: '#7E9A45', veil: 0.62, grain: f([37, 13]) });
/**
 * ต้นไม้เสริม (สุ่มคนละชุดกับป่าเดิม ป่าเดิมไม่ขยับ) : apart = ห่างต้นอื่น · clear = เว้นขอบทางถึงลำต้น
 * lone = กลางทุ่ง : gap ช่อง · chance · group โอกาสเป็นกลุ่ม · more จำนวนเพิ่ม · spread รัศมีกลุ่ม
 * road = ข้างทาง : step ระยะตามทาง · side ห่างขอบทาง · fill ช่วงที่มีแนวไม้ (สูง = น้อย) · edge = ชายป่า : cover ช่วงความทึบ · bank = ริมน้ำ
 */
export const VALLEY_PLANT = f({
  seed: 407, apart: 1.1, clear: 1.1, steep: 0.6, calm: 0.06,
  lone: f({ gap: 8, chance: 0.17, group: 0.4, more: f([1, 4]), spread: f([1.3, 3.6]), mix: f([f(['ash_l', 0.16]), f(['oak_l', 0.18]), f(['oak_b', 0.18]), f(['maple', 0.16]), f(['ash_m', 0.12]), f(['oak_m', 0.1]), f(['hazel', 0.1])]) }),
  road: f({ step: 3.6, side: f([1.2, 3.4]), fill: 0.52, wave: 0.06, mix: f([f(['ash_m', 0.18]), f(['birch', 0.14]), f(['birch_b', 0.12]), f(['maple', 0.14]), f(['oak_m', 0.12]), f(['spruce', 0.08]), f(['ash_s', 0.08]), f(['hazel', 0.08]), f(['berry', 0.06])]) }),
  edge: f({ gap: 2.4, chance: 0.42, cover: f([0.03, 0.42]), mix: f([f(['scrub', 0.24]), f(['hazel', 0.22]), f(['fern', 0.26]), f(['berry', 0.1]), f(['ash_s', 0.1]), f(['oak_s', 0.08])]) }),
  bank: f({ gap: 2.2, chance: 0.3, reach: 2.8, mix: f([f(['willow', 0.26]), f(['birch', 0.16]), f(['hazel', 0.22]), f(['fern', 0.24]), f(['berry', 0.12])]) }),
});
