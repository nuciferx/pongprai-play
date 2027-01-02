// valleyTownKit.js — ผังวางอาคารริมน้ำของเมือง : จาก configTownKit กับ VALLEY_CLAY → ท่าวางพร้อมใช้ · ตรรกะล้วน หน่วยเกม (ภาพอยู่ใน valleyPlacesView.js)
import { TOWN_KIT } from './configTownKit.js';
import { VALLEY_CLAY } from './configValley.js';
import { WILD } from './valleyLand.js';
import { fromTown, height, waterAt } from './valleyPlan.js';

const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]];
function site(o, i) {
  const [, X, Z, w, d] = VALLEY_CLAY.find((c) => c[0] === o.of), p = fromTown(X, Z);
  const ground = o.low ? Math.min(...CORNERS.map(([a, b]) => height(p.x + a * w, p.z + b * d))) : height(p.x, p.z);
  return { id: `town${i}`, node: o.node, x: p.x, z: p.z, y: (o.float ? waterAt(p.x, p.z).y : ground) + (o.dip ?? 0), yaw: o.yaw ?? 0, roll: 0 };
}
export const TOWN_SITES = WILD ? [] : TOWN_KIT.map(site);
