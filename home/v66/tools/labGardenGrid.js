import { Color, GridHelper, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry } from 'three';
import { GARDEN, LAB } from '../config.js';
import { cellCenters, cellState } from '../gardenPlace.js';

const { grid, tones } = LAB.garden;

export function gardenGrid(root) {
  const centers = cellCenters(), n = Math.sqrt(centers.length);
  const plane = new PlaneGeometry(GARDEN.cell, GARDEN.cell).rotateX(-Math.PI / 2);
  const paint = new MeshBasicMaterial({ transparent: true, opacity: grid.opacity, depthWrite: false });
  const tiles = new InstancedMesh(plane, paint, centers.length);
  const lines = new GridHelper(n * GARDEN.cell, n, grid.line, grid.line);
  Object.assign(lines.material, { transparent: true, opacity: grid.lineOpacity, depthWrite: false });
  const matrix = new Matrix4();
  centers.forEach(({ x, z }, i) => tiles.setMatrixAt(i, matrix.makeTranslation(x, grid.y, z)));
  lines.position.y = grid.y;
  tiles.renderOrder = -2;
  lines.renderOrder = -1;
  root.add(tiles, lines);
  const color = new Color();
  let painted;
  return (visible, site) => {
    tiles.visible = lines.visible = visible;
    if (!visible || painted === site) return;
    centers.forEach(({ x, z }, i) => {
      const { tone } = cellState(x, z, site);
      tiles.setColorAt(i, color.setHex(tones[tone]));
    });
    tiles.instanceColor.needsUpdate = true;
    painted = site;
  };
}
