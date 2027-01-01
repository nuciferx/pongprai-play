import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { CROP, LAB, RULE } from '../config.js';
import { cropGeometry } from '../cropView.js';
import { load } from './labPose.js';
import { comparisonStages, loadTreegen } from './labTreegen.js';

const ui = LAB.shelf;

export function catalog(models, trees) {
  const rows = new Map();
  for (const id of Object.keys(CROP)) {
    const stages = Array.from({ length: RULE.ripe + 1 }, (_, i) => [i, LAB.plot.stage + ' ' + i]);
    rows.set(id, stages);
  }
  rows.set('orange', ui.orange.map((label, i) => [i + 5, label]));
  for (const id of ui.treeIds) {
    const stages = ui.stages.map((label, i) => [i, label]);
    stages.push(['stump', ui.stump]);
    const found = stages.filter(([stage]) => models[id + '_' + stage]?.parts?.plant?.pos?.length);
    if (found.length) rows.set(id, found);
  }
  if (trees.length) rows.set('treegen', comparisonStages(trees, models));
  return rows;
}

function arrange(root, models, id, stages, material, person) {
  const plants = stages.map(([stage]) => {
    if (stage.mesh) {
      root.add(stage.mesh);
      return stage;
    }
    const geo = cropGeometry(models, stage.id ?? id, stage.stage ?? stage);
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new Vector3());
    const mesh = new Mesh(geo, material);
    mesh.castShadow = true;
    root.add(mesh);
    return { mesh, size };
  });
  const slot = plants.map(p => Math.max(ui.gap * 0.6, p.size.x * 0.92));
  const tail = Math.max(0.8, ui.gap);
  const width = slot.reduce((a, b) => a + b, 0) + tail;
  const depth = Math.max(0.65, ...plants.map(p => p.size.z));
  const base = new Mesh(new BoxGeometry(width, ui.depth, depth), new MeshStandardMaterial({ color: ui.base }));
  base.position.y = -ui.depth / 2;
  base.receiveShadow = true;
  root.add(base);
  person.position.x = width / 2 - tail / 2;
  person.scale.setScalar(1 / person.userData.world);
  let x = -width / 2;
  plants.forEach(({ mesh }, i) => { mesh.position.x = x + slot[i] / 2; x += slot[i]; });
  return { plants, width, depth, height: Math.max(1.75, ...plants.map(p => p.size.y)) };
}

function framing(view, row, selected) {
  const plant = row.plants[selected];
  const { x: w, y: h, z: d } = plant?.size ?? { x: row.width, y: row.height, z: row.depth };
  const aspect = view.camera.aspect;
  const distance = Math.max(0.28, h * (plant ? 2.8 : 2.2), w * (plant ? 2.15 : 1.75) / aspect) + d * 0.6;
  view.preset([0, plant ? 0.32 : ui.tilt, distance / Math.max(1, 0.68 / aspect),
    h * 0.44, 0, plant?.mesh.position.x ?? 0]);
}

function labelView(container, stages, select) {
  container.replaceChildren();
  const buttons = stages.map(([, text, short], i) => {
    const button = document.createElement('button');
    button.textContent = short ?? text;
    if (short) button.setAttribute('aria-label', text);
    button.addEventListener('click', () => select(i));
    container.append(button);
    return button;
  });
  return (row, camera, selected) => {
    let right = -Infinity;
    row.plants.forEach(({ mesh }, i) => {
      const p = mesh.position.clone().project(camera);
      const x = (1 + p.x) * container.clientWidth / 2;
      const y = (1 - p.y) * container.clientHeight / 2;
      const button = buttons[i];
      button.hidden = selected >= 0 || x < right + 23 || p.z > 1;
      if (button.hidden) return;
      button.style.left = x + 'px';
      button.style.top = y + 15 + 'px';
      right = x + button.offsetWidth / 2;
    });
  };
}

function pickPlant(point, camera, root, row) {
  const ray = new Raycaster();
  ray.setFromCamera(point, camera);
  const hit = ray.intersectObjects(root.children)[0];
  if (!hit) return -1;
  let target = hit.object;
  while (target.parent !== root) target = target.parent;
  const index = row.plants.findIndex(p => p.mesh === target);
  if (index >= 0) return index;
  const gaps = row.plants.map(p => Math.abs(p.mesh.position.x - hit.point.x));
  return gaps.indexOf(Math.min(...gaps));
}

export function labShelf(scene, player, choices, find, view) {
  const root = new Group(), labels = find('#labels'), models = { ...player.art.crops };
  const trees = [];
  scene.add(root);
  root.visible = false;
  let row, select, selected, person, draw, current = Object.keys(CROP)[0];
  function resize() { if (root.visible && row) framing(view, row, selected); }
  function show(id) {
    current = id;
    if (!root.visible) return;
    for (const mesh of root.children) {
      if (!mesh.isMesh) continue; // Cached GLTF scenes are reused across shelf visits.
      mesh.geometry.dispose();
      if (mesh.material !== player.material) mesh.material.dispose();
    }
    root.clear();
    const stages = catalog(models, trees).get(id);
    row = arrange(root, models, id, stages, player.material, person);
    find('#stages').replaceChildren();
    const entries = stages.map(([, label], i) => [i, label]);
    select = choices(find('#stages'), [[-1, ui.all], ...entries], i => { selected = i; resize(); });
    draw = labelView(labels, stages, select);
    select(-1);
    find('#current').textContent = LAB.plants[id];
  }
  function menu(refresh = false) {
    find('#species').replaceChildren();
    const items = [...catalog(models, trees).keys()].map(key => [key, LAB.plants[key]]);
    choices(find('#species'), items, id => { if (!refresh) show(id); })(current);
    refresh = false;
  }
  return shelfControls({ menu, models, trees, resize, root, labels, find,
    tap(point, camera) { select(pickPlant(point, camera, root, row)); },
    open(slot) { person = slot; },
    tick(dt) { player.hero.update(dt); view.camera.updateMatrixWorld(); draw(row, view.camera, selected); },
  });
}

function shelfControls({ menu, models, trees, tap, resize, root, labels, find, open, tick }) {
  let loading;
  find('#scale').textContent = ui.person;
  return {
    tap, resize, tick,
    open(slot) {
      root.visible = true;
      labels.hidden = false;
      open(slot);
      menu();
      if (loading) return;
      const local = load(ui.file).then(data => {
        Object.assign(models, data.crops ?? data);
        menu(true);
      }).catch(() => {});
      loading = Promise.all([local, loadTreegen()]).then(([, generated]) => {
        trees.push(...generated);
        if (trees.length) menu(true);
      });
    },
    close() { root.visible = false; labels.hidden = true; },
  };
}
