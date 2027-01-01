// marketKit.js — อาคาร กำแพง ของประดับ และพืชเลื้อยของตลาดจากชุดโมเดลปั้น (marketkit/*.glb + gatekit) · โหนดที่ขาดใช้โมเดลเดิมจาก marketModels.js
import { MARKET_DECOR, MARKET_DRESS, MARKET_KIT as KIT } from './configMarketYard.js';
import { loadKit, placer, rowsOf } from './kitParts.js';
import { buildings, props, wallSpots } from './marketModels.js';
import { BUILDINGS, PROPS, height } from './marketPlan.js';

export const marketKit = () => loadKit(KIT.files);
/** ชื่อโหนดของชิ้นที่ i (คีย์ที่มีหลายแบบสลับกันตามลำดับ) */
const nodeOf = (o, i) => { const n = KIT.node[o.key]; return Array.isArray(n) ? n[i % n.length] : n; };

export function createMarketKit(v, art) {
  marketKit().then((kit) => {
    const put = placer(v, kit, KIT.see, height), has = (o, i) => kit.has(nodeOf(o, i)), still = PROPS.filter((o) => !o.rig), walls = kit.has(KIT.walls[0]);
    put(BUILDINGS.map((o) => ({ ...o, yaw: KIT.yaw[o.key] ?? o.yaw })), nodeOf, true); put(still, nodeOf, true);
    if (walls) put(wallSpots(), (_, i) => KIT.walls[(i * 2) % KIT.walls.length], true);
    put(rowsOf(MARKET_DECOR), (o) => o.node, true); put(rowsOf(MARKET_DRESS), (o) => o.node, false);
    v.put('town', buildings(art, BUILDINGS.filter((o, i) => !has(o, i)), !walls), { mat: v.seeThrough(KIT.see) }); v.put('yard', props(art, still.filter((o, i) => !has(o, i))));
  });
}
