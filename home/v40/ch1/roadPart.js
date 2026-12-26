// roadPart.js — ชิ้นส่วนการเดินทาง : การ์ดเลือกทางที่ทางออกของแผนที่
import { timeText, tripMinutes } from '../beastsTrip.js';
import { SITES } from '../config.js';
import { ROAD_PANEL, ROAD_TEXT } from './configRoad.js';
import { roadGo, roadsFrom } from './roadRules.js';

export const roadPart = (g, S) => ({
  id: 'road',
  panels: ({ hud, play }) => ({
    [ROAD_PANEL]() {
      const list = roadsFrom(g, S), sub = (id) => `${ROAD_TEXT.walk} ${timeText(tripMinutes(g, S.id, id))}`;
      hud.choose(ROAD_TEXT.title, list.map((id) => ({ id, label: SITES[id].name, sub: sub(id), ok: true })), (i) => play(roadGo(g, S, list[i])));
    },
  }),
});
