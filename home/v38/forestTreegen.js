import { Color, Group, InstancedMesh, Matrix4, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { noise } from 'quad/mesh.js';
import { FOREST } from './config.js';

function chooseModel({ kind, seed }) {
  const models = FOREST.models[kind];
  let roll = noise(seed, 6);
  for (const model of models) {
    roll -= model.weight;
    if (roll <= 0) return model;
  }
  return models.at(-1);
}

function batches(spots) {
  const groups = new Map();
  for (const spot of spots) {
    const model = chooseModel(spot);
    if (!groups.has(model)) groups.set(model, []);
    groups.get(model).push(spot);
  }
  return groups;
}

function instances(part, model, spots) {
  const mesh = new InstancedMesh(part.geometry, part.material, spots.length);
  const pose = new Object3D(), matrix = new Matrix4(), tint = new Color();
  spots.forEach(({ x, y, z, seed, kind, scale }, i) => {
    const size = kind === 'low' ? FOREST.shrub : FOREST.tree;
    pose.position.set(x, y - size.sink, z);
    pose.rotation.y = noise(seed, 7) * Math.PI * 2;
    pose.scale.set(model.width, model.height, model.width).multiplyScalar(scale);
    pose.updateMatrix();
    mesh.setMatrixAt(i, matrix.multiplyMatrices(pose.matrix, part.matrixWorld));
    mesh.setColorAt(i, tint.setScalar(0.82 + 0.36 * noise(seed, 8)));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

async function loadBatch(loader, model, spots) {
  const url = new URL('./treegen/' + model.file, import.meta.url);
  const { scene } = await loader.loadAsync(url.href);
  scene.updateMatrixWorld();
  const parts = [];
  scene.traverse(part => {
    if (part.isMesh) parts.push(instances(part, model, spots));
  });
  if (!parts.length) throw new Error(model.file);
  return parts;
}

export async function loadForest(spots) {
  const loader = new GLTFLoader();
  try {
    const groups = await Promise.all([...batches(spots)].map(([model, trees]) => loadBatch(loader, model, trees)));
    const forest = new Group();
    forest.name = 'TreeGenForest';
    for (const meshes of groups) forest.add(...meshes);
    return forest;
  } catch (error) {
    console.warn('โหลดป่า TreeGen ไม่สำเร็จ ใช้ป่าเดิมแทน', error);
    return null;
  }
}
