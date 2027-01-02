// configMine.js — ผังลานเหมืองบนเขาสูง · เมตร ในกรอบลาน : กลางลาน = 0,0 · −Z = ผา · +Z = ออกจากเขา
const f = Object.freeze;
export const MINE_FILES = f(['./valleykit/mine.glb']);
const bare = (r) => f({ bare: f([f([0, 0, r])]) });
/** [โหนด, x, z, หัน, เพิ่มเติม] · เพิ่มเติมใช้คีย์เดียวกับ PLACES (configPlaces.js) */
export const MINE_LAYOUT = f([
  f(['mine_gate', 0, -15.6, 0, f({ clear: 9, ...bare(4) })]), f(['mine_tower', 10.2, -5.5, 0, f({ clear: 9, ...bare(4.5) })]), f(['mine_bunker', -10, -4.5, 0.35, f({ clear: 7, ...bare(3.4) })]),
  f(['mine_track', 0, -12.6, 0, bare(3)]), f(['mine_track', 0, -6.6, 0, bare(3)]), f(['mine_cart', 0, -6.2, 0]),
  f(['mine_ore', -8, 3.2, 0.4]), f(['mine_ore', -4.6, -9.6, 2.1]), f(['mine_waste', 6.5, 9.5, 1.2]),
]);
