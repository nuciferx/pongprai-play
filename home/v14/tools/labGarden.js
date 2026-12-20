import { Group } from 'three';
import { GARDEN, LAB } from '../config.js';
import { countBeds, fruitStage, pipeRun, snap } from '../gardenPlace.js';
import { gardenSite, inspect, shaded } from './labGardenRules.js';
import { gardenView } from './labGardenView.js';

const ui = LAB.garden;
const { pump, tankLitres, canLitres } = GARDEN.water;

function waterControls(find, view) {
  const button = find('#crank'), fill = find('#fill'), label = find('#litres');
  let tank, last, litres = 0;
  function update(seconds = 0) {
    litres = Math.min(tankLitres, litres + seconds * canLitres / ui.seconds);
    if (tank) view.level(tank, litres, seconds);
    label.textContent = ui.level(Math.floor(litres));
    button.disabled = !tank || litres >= tankLitres;
    fill.disabled = litres < canLitres;
    if (button.disabled) last = null;
  }
  function tick() {
    if (last == null) return;
    const now = performance.now(), elapsed = (now - last) / 1000;
    last = now;
    update(elapsed);
  }
  function stop() { tick(); last = null; }
  button.textContent = ui.crank;
  fill.textContent = ui.fill;
  fill.addEventListener('click', () => { litres -= canLitres; update(); });
  button.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || button.disabled) return;
    button.setPointerCapture(e.pointerId);
    last = performance.now();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, stop);
  button.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  return { tick, stop, set(node) {
    tank = node;
    if (!tank) litres = 0;
    update();
  } };
}

function bindPanel(find, choices, state, panel, refresh, preview) {
  const day = find('#day'), rings = find('#rings');
  day.min = day.value = GARDEN.growDays[0];
  day.max = GARDEN.growDays.at(-1);
  day.addEventListener('input', refresh);
  rings.textContent = ui.rings;
  rings.addEventListener('click', () => { state.rings = !state.rings; refresh(); });
  for (const id of ['rotate', 'place', 'cancel']) find('#' + id).textContent = ui[id];
  find('#rotate').addEventListener('click', () => {
    state.yaw = state.yaw ? 0 : GARDEN.turn;
    if (state.spot) state.spot.yaw = state.yaw;
    preview();
  });
  find('#cancel').addEventListener('click', () => { state.spot = null; preview(); });
  find('#place').addEventListener('click', () => {
    if (!state.spot || !inspect(state.spot, state.site).ok) return;
    state.items.push(state.spot);
    state.spot = null;
    refresh();
  });
  const pick = choices(find('#gardenItems'), Object.entries(ui.items), kind => {
    state.kind = kind;
    panel.mode(false);
  });
  choices(find('#landMode'), [[false, ui.tree], [true, ui.title]], active => {
    state.active = active;
    find('#garden').hidden = !active;
    find('#treePick').hidden = find('#sizes').hidden = active;
    panel.mode(false);
  })(false);
  pick(state.kind);
}

export function labGarden({ root, planted, world, panel, choices, find }) {
  const layer = new Group(), added = new Group();
  root.add(layer);
  const view = gardenView(layer, world.models, world.solid, world.growth);
  const water = waterControls(find, view);
  const state = { items: [], kind: 'bed', yaw: 0, rings: true };
  function preview() {
    const { spot, site, stage } = state;
    const verdict = spot && inspect(spot, site);
    view.ghost(spot, verdict?.tone, stage);
    const label = find('#verdict');
    const tank = spot?.kind === 'tank' ? spot : site.props.find(p => p.kind === 'tank');
    const note = verdict ? ui.reasons[verdict.reason] ?? ui.ready : ui.beds(countBeds(site.beds));
    label.textContent = tank ? ui.route(note, ui.pipes(pipeRun(pump, tank))) : note;
    label.dataset.tone = verdict?.tone ?? '';
    find('#rotate').disabled = state.kind !== 'bed' || panel.state.remove;
    find('#place').disabled = !verdict?.ok;
    find('#cancel').disabled = !spot;
  }
  function refresh() {
    const trees = planted.children.map(node => node.userData.landTree);
    state.site = gardenSite(world.P, state.items, trees);
    state.stage = fruitStage(+find('#day').value);
    find('#growth label').textContent = ui.day + find('#day').value;
    find('#rings').setAttribute('aria-pressed', state.rings);
    find('#clearTrees').disabled = !planted.children.length && !state.items.length;
    layer.visible = state.active || state.items.length > 0;
    view.reset();
    added.clear();
    let tank;
    for (const item of state.items) {
      const group = view.draw(item, state.stage);
      group.userData.item = item;
      added.add(group);
      if (item.kind === 'tank') tank = group;
      if (state.rings && state.active && GARDEN.fruit[item.kind]) view.ring(item);
    }
    water.set(tank);
    view.cover(state.items);
    const fruit = world.P.trees.map(t => ({ ...t, kind: 'orange' })).concat(state.site.trees);
    if (state.active) for (const bed of state.site.beds) if (shaded(bed, fruit)) view.shade(bed);
    preview();
  }
  return controller({ root, planted, added, state, find, choices, panel, water, refresh, preview });
}

function controller({ root, planted, added, state, find, choices, panel, water, refresh, preview }) {
  root.add(added);
  function mode() {
    water.stop();
    state.spot = null;
    if (find('#land').hidden) return;
    find('#pad').hidden = state.active;
    if (state.active && !panel.state.remove) find('small').textContent = ui.hint;
    refresh();
  }
  panel.state.onMode = mode;
  panel.state.hasItems = () => state.items.length > 0;
  panel.state.onClear = () => { state.items = []; };
  bindPanel(find, choices, state, panel, refresh, preview);
  function remove(ray, hit) {
    const nodes = [...added.children, ...planted.children];
    added.updateWorldMatrix(true, true);
    planted.updateWorldMatrix(true, true);
    const near = node => Math.hypot(node.position.x - hit.x, node.position.z - hit.z) <= ui.pickRadius;
    let node = (hit && nodes.find(near)) || ray.intersectObjects(nodes)[0]?.object;
    if (!node) return;
    while (node.parent !== planted && node.parent !== added) node = node.parent;
    if (node.parent === planted) node.removeFromParent();
    else state.items = state.items.filter(item => item !== node.userData.item);
    panel.report();
    refresh();
  }
  return { remove, refresh, mode, tick: water.tick, stop: water.stop,
    tap(hit) {
      if (!state.active) return false;
      state.spot = hit && { ...snap(hit.x, hit.z), yaw: state.kind === 'bed' ? state.yaw : 0, kind: state.kind };
      preview();
      return true;
    },
  };
}
