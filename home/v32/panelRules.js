// panelRules.js — จุดแตะที่เปิดแผงของแผนที่ (เคาน์เตอร์ร้านแลกของ บอร์ดงาน) · S.panels = [{ x, z, r, label, panel }] · ตรรกะล้วน ไม่รู้จัก DOM
// แตะแล้วได้เหตุการณ์ { type: 'panel', panel } ให้ siteMain.js เรียกแผงตามชื่อจาก SITE.panels
export const panelThings = (list = []) => list.map((p, i) => ({ kind: 'panel', i, x: p.x, z: p.z, r: p.r ?? 0.7 }));
export const panelOffer = (list, i) => ({ label: list[i].label, anim: null, ms: 0 });
export const panelAct = (list, o) => [{ type: 'panel', panel: list[o.i].panel }];
