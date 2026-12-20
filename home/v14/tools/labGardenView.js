import { DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { Bucket } from 'quad/mesh.js';
import { BED, GARDEN, LAB } from '../config.js';
import { bedRect, pipeRun } from '../gardenPlace.js';
import { height } from '../plot.js';

const ui = LAB.garden;
const { pump, pipeLength, tankLitres } = GARDEN.water;

function library(models, solid) {
  const cache = new Map();
  return (id, part, material = solid) => {
    const key = id + '/' + part;
    if (!cache.has(key)) {
      const bucket = new Bucket();
      const model = models[id];
      bucket.model(part ? { parts: { [part]: model.parts[part] } } : model, { x: 0, y: 0, z: 0 }, 1);
      cache.set(key, bucket.geometry());
    }
    const mesh = new Mesh(cache.get(key), material);
    mesh.castShadow = material === solid;
    return mesh;
  };
}

function at({ x, z, yaw = 0 }) {
  const group = new Group();
  group.position.set(x, height(x, z), z);
  group.rotation.y = yaw;
  return group;
}

function tint(color, opacity) {
  return new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, side: DoubleSide });
}

function connect(group, spot, mesh, material) {
  const { length, pipes } = pipeRun(pump, spot);
  const dx = spot.x - pump.x, dz = spot.z - pump.z;
  for (let i = 0; i < pipes; i++) {
    const start = i * pipeLength, size = Math.min(pipeLength, length - start);
    const t = (start + size / 2) / length;
    const x = pump.x + dx * t, z = pump.z + dz * t;
    const pipe = mesh('pipe', 'body', material);
    pipe.position.set(x, height(x, z) + 0.025, z);
    pipe.rotation.y = Math.atan2(-dz, dx);
    pipe.scale.x = size / pipeLength;
    group.add(pipe);
  }
}

function guides() {
  const circle = new RingGeometry(0.964, 1, 64), rectangle = new PlaneGeometry(BED.w, BED.d);
  const faint = tint(0xffffff, 0.42), shade = tint(ui.tones.shade, 0.47);
  function mark(group, geometry, material, radius = 1) {
    const mesh = new Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.15;
    mesh.scale.setScalar(radius);
    group.add(mesh);
  }
  return {
    shade(group) { mark(group, rectangle, shade); },
    rings(group, fruit, material) {
      mark(group, circle, material ?? faint, fruit.canopy);
      if (material) mark(group, circle, faint, fruit.spacing / 2);
    },
  };
}

function pumpView(root, mesh) {
  const base = at(pump), pivot = new Group(), crank = mesh('pump_hand', 'crank');
  pivot.position.fromArray(ui.pivot);
  crank.position.copy(pivot.position).negate();
  pivot.add(crank);
  base.add(mesh('pump_hand', 'body'), pivot);
  root.add(base);
  return pivot;
}

// Home's direct instanced meshes are grass and flowers. Keep the original transforms for removal.
function groundCover(root) {
  const patches = root.children.filter(m => m.isInstancedMesh).map(mesh => ({
    mesh, original: mesh.instanceMatrix.array.slice(),
  }));
  const hidden = new Matrix4().makeScale(0, 0, 0);
  return items => {
    const beds = items.filter(item => item.kind === 'bed').map(bedRect);
    for (const { mesh, original } of patches) {
      mesh.instanceMatrix.array.set(original);
      for (let i = 0; i < mesh.count; i++) {
        const x = original[i * 16 + 12], z = original[i * 16 + 14];
        const inside = b => Math.abs(x - b.x) <= b.w && Math.abs(z - b.z) <= b.d;
        if (beds.some(inside)) mesh.setMatrixAt(i, hidden);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

/** ไม้ผลจาก TreeGen (ระยะ 0–5) · ภาพจางเปลี่ยนวัสดุทุกชิ้นเป็นสีบอกผล · ไม่มีไฟล์ก็ใช้โมเดลเดิมแทน */
function grownTree(growth, mesh, key, material) {
  const scene = growth?.get(key);
  if (!scene) return mesh(key, null, material);
  const tree = scene.clone();
  if (material) tree.traverse(child => { if (child.isMesh) { child.material = material; child.castShadow = false; } });
  return tree;
}

export function gardenView(root, models, solid, growth) {
  const mesh = library(models, solid), pivot = pumpView(root, mesh);
  const guide = guides(), preview = new Group(), marks = new Group(), pipes = new Group();
  const colors = Object.fromEntries(Object.entries(ui.tones).map(([k, c]) => [k, tint(c, 0.58)]));
  root.add(preview, marks, pipes);
  function draw(spot, stage, material) {
    const group = at(spot);
    if (spot.kind === 'bed') {
      group.add(mesh('bed_single', 'frame', material), mesh('bed_single', 'tilled', material));
    } else if (spot.kind === 'tank') {
      const water = mesh('tank_stand', 'water', material);
      water.name = 'water';
      water.position.y = -ui.depth;
      group.add(mesh('tank_stand', 'stand', material), water);
      connect(material ? preview : pipes, spot, mesh, material);
    } else {
      group.add(grownTree(growth, mesh, spot.kind + '_' + stage, material));
      if (!stage) group.add(mesh('sapling_stake', 'body', material));
    }
    return group;
  }
  function ghost(spot, tone, stage) {
    preview.clear();
    if (!spot) return;
    const group = draw(spot, stage, colors[tone]);
    const fruit = GARDEN.fruit[spot.kind];
    if (fruit) guide.rings(group, fruit, colors[tone]);
    preview.add(group);
  }
  function atMark(spot) {
    const group = at(spot);
    marks.add(group);
    return group;
  }
  return { draw, ghost, cover: groundCover(root.parent),
    reset() { marks.clear(); pipes.clear(); },
    shade(bed) { guide.shade(atMark(bed)); },
    ring(tree) { guide.rings(atMark(tree), GARDEN.fruit[tree.kind]); },
    level(tank, litres, seconds) {
      pivot.rotation.z -= seconds * Math.PI * 2;
      tank.getObjectByName('water').position.y = ui.depth * (litres / tankLitres - 1);
    },
  };
}
