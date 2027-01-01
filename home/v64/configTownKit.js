// configTownKit.js — อาคารริมน้ำของ Ravenmouth ที่ปั้นแล้ว : ตำแหน่งและกล่องกันชนใช้ VALLEY_CLAY ชื่อเดียวกัน
const f = Object.freeze;
export const TOWN_FILES = f(['./valleykit/town.glb']);
/**
 * node = ชิ้นในไฟล์ (มี _far = รูปหยาบ) · of = ชื่อใน VALLEY_CLAY · float = ฐานคือผิวน้ำ ไม่ใช่พื้น · dip = ยก (+) หรือกด (−) จากฐาน (หน่วยเกม)
 * low = ใช้พื้นต่ำสุดใต้ชิ้น · yaw = หันจากท่าเดิม
 */
export const TOWN_KIT = f([
  { node: 'town_sluice', of: 'ประตูรับน้ำ' }, { node: 'town_mill', of: 'โรงสี' },
  { node: 'town_wheel_frame', of: 'กังหันยักษ์' }, { node: 'town_wheel', of: 'กังหันยักษ์', dip: 2.3276 },
  { node: 'town_hull', of: 'หอพักซากเรือ' }, { node: 'town_fishshed', of: 'เพิงปลา' },
  { node: 'town_pontoon', of: 'โป๊ะเหนือ', float: true }, { node: 'town_pontoon', of: 'โป๊ะใต้', float: true, yaw: Math.PI },
  { node: 'town_depot', of: 'คลังพัง', dip: -0.12 }, { node: 'town_sunk_a', of: 'บ้านจมตะวันตก', float: true }, { node: 'town_sunk_b', of: 'บ้านจมตะวันออก', float: true }, { node: 'town_radio', of: 'เสาวิทยุเก่า' },
].map(f));
