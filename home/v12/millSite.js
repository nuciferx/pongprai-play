import { MILL, make } from './millPlan.js';
import { scenes } from './millArt.js';
import { millRig } from './millRig.js';

export const SITE = {
  id: MILL.id, view: MILL.view, make, scenes, rigs: { mill: millRig },
  hello: 'กังหันยังอยู่ แต่ใบพายหักไปสองใบแล้ว',
};
