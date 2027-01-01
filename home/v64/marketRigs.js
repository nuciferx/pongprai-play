// marketRigs.js — จุดซ่อมในตลาด : รอกบ่อหิน (market_well) ตามสัญญา rig ใน machines3d.js · ใช้ rigOf ร่วมกับ gateRigs.js
// โมเดลบ่อชำรุด (market_well_broken) → บ่อซ่อมแล้ว (market_well_fixed) เมื่อ on · ระหว่างนั้นอะไหล่ที่ใส่แล้วโผล่ทีละชิ้นตามช่อง needs [plank, rope, crank]
import { rgb } from 'quad/mesh.js';
import { rigOf } from './gateRigs.js';
import { MARKET_KIT } from './configMarketYard.js';
import { marketKit } from './marketKit.js';
import { put } from './marketModels.js';

const plank = rgb('#b98f5e'), rope = rgb('#d8c08a'), metal = rgb('#8d949a');
/** [x, y, z, กว้าง x, สูง, ลึก z, สี] ตามลำดับช่อง needs · พิกัดในโมเดล (บ่อกว้าง 2.4 สูง ~1.8) */
const PIECES = [
  [0, 1.55, 0, 2.2, 0.1, 0.16, plank],
  [0.25, 0.85, 0.1, 0.05, 0.7, 0.05, rope],
  [1.0, 1.35, 0.12, 0.3, 0.07, 0.07, metal],
];
export const marketWellRig = rigOf('market_well_broken', 'market_well_fixed', PIECES, (b, art, key, o, y) => put(b, art, { key, ...o }, y), MARKET_KIT.well, marketKit);
