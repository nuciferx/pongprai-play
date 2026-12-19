// bag.js — กระเป๋าและเหตุการณ์พื้นฐาน ใช้ร่วมกันทุกไฟล์กติกา
export const has = (g, id) => g.bag[id] ?? 0;
export const add = (g, id, n) => { g.bag[id] = has(g, id) + n; };
export const gain = (id, n) => ({ type: 'gain', id, n });
export const say = (text) => ({ type: 'say', text });
/** สภาพดินในแปลง */
export const SOIL = Object.freeze({ wild: 0, bare: 1, tilled: 2, planted: 3 });
