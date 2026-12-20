import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { LAB } from '../config.js';

const comparison = LAB.shelf.comparison;

async function loadTree(loader, id) {
  const url = new URL(comparison.folder + id + '.glb', import.meta.url);
  const { scene } = await loader.loadAsync(url.href);
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  if (!size.y) throw new Error(id);
  scene.traverse(child => { if (child.isMesh) child.castShadow = true; });
  return { id, mesh: scene, size };
}

export async function loadTreegen() {
  const loader = new GLTFLoader();
  const results = await Promise.allSettled(LAB.shelf.treeIds.map(id => loadTree(loader, id)));
  return results.filter(result => result.status === 'fulfilled').map(result => result.value);
}

export function comparisonStages(trees, models) {
  const stages = [];
  for (const tree of trees) {
    const { id } = tree, stage = comparison.mature[id];
    const label = LAB.plants[id] + ' ';
    stages.push([tree, label + comparison.generated, comparison.generated]);
    if (models[id + '_' + stage]?.parts?.plant?.pos?.length) {
      stages.push([{ id, stage }, label + comparison.local, comparison.local]);
    }
  }
  return stages;
}
