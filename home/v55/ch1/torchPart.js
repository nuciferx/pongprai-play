// torchPart.js — ชิ้นส่วนคบเพลิงกับความมืด : คบมอดตามเวลา ภาพคบในมือซ้าย และกลางคืนที่มืดจริงทุกแผนที่
import { torchStep } from './torchRules.js';

export const torchPart = (g) => ({
  id: 'torch',
  step: () => torchStep(g),
  view: (m) => Promise.all([import('./torchView.js'), import('./nightView.js')]).then(([torch, night]) => {
    const list = [night.createNightView(m), torch.createTorchView(m)];
    return { update: (...a) => list.forEach((x) => x.update(...a)) };
  }),
});
