// configValleyNight.js — สีท้องฟ้า เมฆ ดาว และเงาสะท้อนน้ำช่วงเย็นถึงกลางคืนของแผนที่ใหญ่ (ค่าสีคืนทั้งหมดอยู่ที่นี่)
const f = Object.freeze;

/**
 * ฟ้าและเมฆตามความมืด v.dark (0 = กลางวัน · 1 = มืดสนิท)
 * dusk = เย็นอุ่น (top ยอดฟ้า · band แถบขอบฟ้าอุ่น · cloud เมฆ) · night = คืนมืดน้ำเงินเข้ม
 * split = [จุดเย็นอุ่นเต็มที่, จุดเริ่มเข้าคืน] · cloudMix = [ความชัดเมฆกลางวัน, ความชัดเมฆกลางคืน]
 * star = ดาวในเชดเดอร์ (from เริ่มขึ้นตอนมืดสนิท · color สีดาว · power ความสว่าง · cells ความถี่ตาราง · cut เกณฑ์คัดจุดดาว)
 */
export const SKY_NIGHT = f({
  dusk: f({ top: '#3D4E76', band: '#C4774E', cloud: '#DFA072' }),
  night: f({ top: '#081126', cloud: '#101C36' }),
  split: f([0.45, 0.35]),
  bandPower: 0.55,
  cloudMix: f([0.75, 0.42]),
  star: f({ from: 0.85, color: '#B8CCF0', power: 0.3, cells: 170, cut: 0.972 }),
});

/**
 * น้ำ ละออง และภาพสะท้อนช่วงเย็นถึงกลางคืน
 * hill = สีเนินสะท้อนช่วงเย็นและคืน (กลางวันใช้ WATER_LOOK.hill) · envTint = โทนสีคูณภาพสะท้อนอ่างตอนเย็นและคืน
 * glint = ตัวคูณประกายแสงตอนมืดสนิท · mist = ตัวคูณความทึบละอองตอนมืดสนิท · envMin envMax = ขอบเขตตัวคูณเทียบแสงตอนถ่ายภาพสะท้อน
 * bands = ขอบช่วง v.dark ที่ถ่ายภาพสะท้อนใหม่ (วันละไม่เกินไม่กี่ครั้ง) · hysteresis = ระยะกันสลับไปมา
 */
export const WATER_NIGHT = f({
  dusk: f({ hill: '#2D3428', envTint: '#FFF4EA' }),
  night: f({ hill: '#050914', envTint: '#7A9AD6' }),
  glint: 0.35,
  mist: 0.55,
  envMin: 0.015,
  envMax: 2.5,
  bands: f([0.25, 0.75]),
  hysteresis: 0.08,
});
