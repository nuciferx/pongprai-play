// placePart.js — ชิ้นส่วนวางของ : ท่าวาง ท่ารื้อ กันเดินทะลุ และภาพของทุกชนิดใน PLACE_KINDS
// ปุ่มที่ของแต่ละชิ้นเป็นของชิ้นส่วนชนิดนั้นเอง (กองไฟ = firePart.js)
import { PLACE_ACT } from './configPlace.js';
import { placeNow, placedBlock, takeNow } from './placeRules.js';

export const placePart = (g, S) => ({
  id: 'place',
  acts: { [PLACE_ACT.here]: placeNow, [PLACE_ACT.take]: (game, site, o) => takeNow(game, o.i) },
  block: (p, from, radius) => placedBlock(g, S.id, p, radius),
  view: (m) => import('./placeView.js').then((x) => x.createPlaceView(m)),
});
