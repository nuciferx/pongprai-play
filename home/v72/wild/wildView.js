// wildView.js — แถบเลขแผนที่กับปุ่มสุ่มใหม่ ใช้ได้ทั้งเมาส์และนิ้ว (หน้าตาอยู่ใน ui/wild.css)
import { button, el } from '../play/dom.js';
import { WILD_TEXT as T } from './configWild.js';
import { anySeed, linkOf } from './wildSeed.js';

export function createSeedBar(seed) {
  const box = el('div'), again = button('w-again', () => { again.disabled = true; again.textContent = T.wait; location.assign(linkOf(anySeed())); }, T.again);
  box.id = 'w-seed'; box.append(el('span', '', `${T.seed} ${seed}`), again);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../ui/wild.css', import.meta.url).href }));
  document.body.append(box);
}
