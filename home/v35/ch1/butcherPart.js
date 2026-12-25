// butcherPart.js — ชิ้นส่วนชำแหละ : งานของตัวที่หิ้วอยู่ และภาพ · แถวในหน้าทำของอยู่ใน craftPart.js · ซากในทุ่งอยู่ใน huntingRules.js
import { cutBag } from './butcherRules.js';
import { BUTCHER_ACT } from './configButcher.js';

export const butcherPart = () => ({
  id: 'butcher',
  acts: { [BUTCHER_ACT.bag]: (g, S, o) => cutBag(g, o.way) },
  view: (m) => import('./butcherView.js').then((x) => x.createButcherView(m)),
});
