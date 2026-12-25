import { Box3, Vector3, DoubleSide, Group, Mesh, MeshStandardMaterial, Raycaster } from 'three';
import { LAB, LAND, PLACE } from '../config.js';
import { height, isWet, makePlot } from '../plot.js';
import { newGame } from '../rules.js';
import { createHomeScene } from '../homeScene.js';
import { sceneParts } from '../view.js';
import { cropGeometry } from '../cropView.js';
import { catalog } from './labShelf.js';
import { load } from './labPose.js';
import { loadGrowth, loadTreegen } from './labTreegen.js';
import { loadWalkIn } from '../walkIn.js';
import { labGarden } from './labGarden.js';

const ui = LAB.land;
const shelf = LAB.shelf;

async function landscape(root, art) {
  const P = makePlot();
  const solid = new MeshStandardMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  const v = { scene: root, solid, time: { value: 0 }, parts: {} };
  v.put = sceneParts(v);
  const [world, data, generated, water, growth, beds, parts] = await Promise.all([
    createHomeScene(v, P, newGame(P), art), load(shelf.file), loadTreegen(), load(LAB.garden.file), loadGrowth(),
    loadWalkIn(LAB.plot.file), loadWalkIn(LAB.garden.parts),
  ]);
  const models = { ...(data.crops ?? data), ...art.crops };
  const rows = catalog(models, []);
  const menu = new Map([...shelf.treeIds, 'orange'].map(id => [id, rows.get(id)]));
  if (generated.length) menu.set('treegen', generated.map(tree => [tree, tree.label]));
  const cache = new Map();
  function tree(id, stage) {
    if (stage.mesh) return stage.mesh.clone();
    const key = id + '_' + stage;
    if (!cache.has(key)) cache.set(key, cropGeometry(models, id, stage));
    const mesh = new Mesh(cache.get(key), solid);
    mesh.castShadow = true;
    return mesh;
  }
  const modelsById = new Map(generated.map(t => [t.id, t.mesh]));
  const ready = ui.garden.every(t => modelsById.has(t.id));
  return { ...world, P, beds, parts, solid, models: { ...water, ...(data.crops ?? data) }, growth, height, menu, tree, modelsById, ready };
}

function plant(group, tree, { x, z, scale, yaw }) {
  const size = new Box3().setFromObject(tree, true).getSize(new Vector3());
  const canopy = scale * Math.max(size.x, size.z) / 2;
  tree.position.set(x, height(x, z), z);
  tree.rotation.y += yaw;
  tree.scale.multiplyScalar(scale);
  tree.userData.landTree = { x, z, kind: 'other', canopy, r: scale * LAB.garden.treeRadius };
  group.add(tree);
  tree.updateMatrixWorld();
}

function sampleGarden(world, planted, panel) {
  if (!world.ready) return panel.report(ui.missing);
  planted.clear();
  for (const item of ui.garden) {
    plant(planted, world.modelsById.get(item.id).clone(), item);
  }
  panel.mode(false);
  panel.report();
}

function picker(find, choices, planted) {
  const species = find('#treePick select'), stages = find('#treePick select:last-child');
  const clear = find('#clearTrees'), hint = find('small'), count = find('#treeCount');
  const state = {};
  species.setAttribute('aria-label', ui.tree);
  stages.setAttribute('aria-label', LAB.plot.stage);
  clear.textContent = ui.clear;
  function report(note) {
    count.textContent = note || planted.children.length + ' ' + ui.count;
    clear.disabled = !planted.children.length && !state.hasItems?.();
  }
  const mode = choices(find('#plantTools'), [[false, ui.plant], [true, ui.remove]], remove => {
    state.remove = remove;
    if (!find('#land').hidden) hint.textContent = remove ? ui.picking : ui.hint;
    state.onMode?.();
  });
  choices(find('#sizes'), ui.sizes.map(n => [n, ui.enlarge + n]), n => { state.size = n; })(1);
  clear.addEventListener('click', () => { planted.clear(); state.onClear?.(); mode(false); report(); });
  function populate(menu) {
    species.replaceChildren(...Array.from(menu.keys(), id => new Option(LAB.plants[id], id)));
    function change() {
      const id = species.value;
      stages.replaceChildren(...menu.get(id).map(([key, label], i) => new Option(label, i)));
      stages.selectedIndex = shelf.comparison.mature[id] ?? 0;
    }
    species.addEventListener('change', () => { change(); mode(false); });
    stages.addEventListener('change', () => mode(false));
    change();
    report();
  }
  function create(world) {
    const id = species.value;
    const [stage] = world.menu.get(id)[stages.selectedIndex];
    return world.tree(id, stage);
  }
  return { state, create, report, populate, mode };
}

function placement(planted, panel) {
  const ray = new Raycaster();
  return (point, camera, world) => {
    if (!world) return;
    camera.updateMatrixWorld();
    ray.setFromCamera(point, camera);
    const hit = ray.intersectObject(world.ground.mesh)[0]?.point;
    if (panel.state.remove) return world.editor.remove(ray, hit);
    if (world.editor.tap(hit)) return;
    if (!hit || Math.max(Math.abs(hit.x), Math.abs(hit.z)) >= LAND.plot || isWet(hit.x, hit.z)) {
      return panel.report(ui.outside);
    }
    const yaw = (Math.random() * 2 - 1) * ui.turn;
    plant(planted, panel.create(world), { x: hit.x, z: hit.z, scale: panel.state.size, yaw });
    world.editor.refresh();
    panel.report();
  };
}

function setLight(sun, light, value) {
  if (value) sun.position.fromArray(ui.sun);
  else sun.position.copy(light);
  const span = value ? LAND.half : 1;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
  sun.shadow.camera.updateProjectionMatrix();
}

function setup(player, world, root, planted, panel, choices, find) {
  panel.populate(world.menu);
  world.editor = labGarden({ player, root, planted, world, panel, choices, find });
  sampleGarden(world, planted, panel);
  return world;
}

export function labLand({ scene, player, choices, find, view, drive, sun }) {
  const root = new Group(), planted = new Group(), light = sun.position.clone();
  const panel = picker(find, choices, planted), place = placement(planted, panel);
  root.visible = false;
  root.add(planted);
  scene.add(root);
  let world, loading;
  const arrange = find('#arrangeGarden');
  arrange.textContent = ui.arrange;
  arrange.addEventListener('click', () => sampleGarden(world, planted, panel));
  function enable(value) {
    root.visible = value;
    scene.getObjectByName('studioFloor').visible = !value;
    if (value) world.editor.mode();
    else { find('#pad').hidden = true; world?.editor.stop(); }
    drive.land(value);
    setLight(sun, light, value);
    player.land(value ? world : null);
  }
  async function open() {
    view.preset(ui.view);
    panel.mode(false);
    find('#land').inert = true;
    panel.report(ui.loading);
    try {
      loading ??= landscape(root, player.art).then(result => setup(player, result, root, planted, panel, choices, find));
      world = await loading;
      if (find('#land').hidden) return;
      find('#land').inert = false;
      enable(true);
      panel.report(world.ready ? null : ui.missing);
      Object.assign(player.hero.at, PLACE.start);
      player.hero.update(0);
    } catch (error) {
      console.error(error);
      loading = null;
      root.clear().add(planted);
      panel.report(ui.error);
    }
  }
  return {
    open, close() { enable(false); },
    tap(point, camera) { place(point, camera, world); },
    tick(dt) { if (root.visible && !world.editor.tick(dt)) drive.walkLand(view.yaw, dt); },
  };
}
