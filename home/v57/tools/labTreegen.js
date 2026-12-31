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
  const label = LAB.plants[id] + ' (' + comparison.generated + ')';
  return { id, mesh: scene, size, label };
}

const cache = new Map();

export async function loadTreegen() {
  const loader = new GLTFLoader();
  const ids = [...LAB.shelf.treeIds, ...comparison.extraIds];
  const results = await Promise.allSettled(ids.map(id => {
    if (!cache.has(id)) cache.set(id, loadTree(loader, id).catch(error => {
      cache.delete(id);
      throw error;
    }));
    return cache.get(id);
  }));
  return results.filter(result => result.status === 'fulfilled').map(({ value }) =>
    ({ ...value, mesh: value.mesh.clone() }));
}

export function comparisonStages(trees, models) {
  const stages = [];
  for (const tree of trees) {
    const { id } = tree, stage = comparison.mature[id];
    stages.push([tree, tree.label, comparison.generated]);
    if (stage != null && models[id + '_' + stage]?.parts?.plant?.pos?.length) {
      stages.push([{ id, stage }, LAB.plants[id] + ' ' + comparison.local, comparison.local]);
    }
  }
  return stages;
}

/** ระยะโตของไม้ผลจาก TreeGen : Map('<kind>_<stage>' → scene) · kind ตาม LAB.garden.grown */
export async function loadGrowth(stages = 6) {
  const loader = new GLTFLoader(), found = new Map();
  const jobs = Object.entries(LAB.garden.grown).flatMap(([kind, id]) =>
    Array.from({ length: stages }, (_, i) => loadTree(loader, id + '_' + i)
      .then(tree => found.set(kind + '_' + i, tree.mesh), () => null)));
  await Promise.all(jobs);
  return found;
}
