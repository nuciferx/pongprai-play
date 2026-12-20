import { GARDEN, LAB } from '../config.js';
import { bedLayout } from '../beds.js';
import { bedRect, canReach, checkBed, checkTree, countBeds } from '../gardenPlace.js';

const ui = LAB.garden;
const { pump } = GARDEN.water;
const blocked = reason => ({ ok: false, tone: 'no', reason });

export function gardenSite(P, items, planted) {
  const trees = [...planted];
  const beds = bedLayout().plots.map(p => ({ ...p, yaw: 0 }));
  const props = [{ ...pump, r: ui.pumpRadius }];
  for (const item of items) {
    if (item.kind === 'bed') beds.push(item);
    else if (item.kind === 'tank') props.push({ ...item, r: ui.tankRadius });
    else trees.push(item);
  }
  return { P, beds, trees, props };
}

function tankCheck(spot, site) {
  if (site.props.some(p => p.kind === 'tank')) return blocked('taken');
  if (!canReach(pump, spot)) return blocked('far');
  const center = checkTree(spot, 'other', site);
  if (!center.ok) return center;
  // checkTree treats non-fruit objects as points. Sample the tank rim as well.
  const samples = 16;
  for (let i = 0; i < samples; i++) {
    const angle = i * 2 * Math.PI / samples;
    const x = spot.x + ui.tankRadius * Math.cos(angle), z = spot.z + ui.tankRadius * Math.sin(angle);
    const edge = checkTree({ x, z }, 'other', site);
    if (!edge.ok) return edge;
  }
  return center;
}

export function inspect(spot, site) {
  if (spot.kind === 'tank') return tankCheck(spot, site);
  if (spot.kind !== 'bed') return checkTree(spot, spot.kind, site);
  return countBeds(site.beds).full ? blocked('full') : checkBed(spot, site);
}

// Existing beds can fail other placement rules, so test the mature canopy independently.
export function shaded(bed, trees) {
  const { x, z, w, d } = bedRect(bed);
  return trees.some(t => {
    const dx = Math.max(0, Math.abs(x - t.x) - w), dz = Math.max(0, Math.abs(z - t.z) - d);
    return Math.hypot(dx, dz) < GARDEN.fruit[t.kind]?.canopy - 1e-9;
  });
}
