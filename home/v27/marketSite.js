import { MARKET, make } from './marketPlan.js';
import { scenes } from './marketArt.js';
import { marketWellRig } from './marketRigs.js';
import { marketPanels } from './marketPanels.js';
import { MARKET_HELLO } from './configTown.js';

export const SITE = {
  id: MARKET.id, view: MARKET.view, make, scenes, rigs: { market_well: marketWellRig }, panels: marketPanels,
  hello: MARKET_HELLO,
};
