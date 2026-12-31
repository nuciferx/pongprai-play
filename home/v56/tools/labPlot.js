import { Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { BED, CROP, LAB, RULE } from '../config.js';
import { makePlot } from '../plot.js';
import { newGame, offerAt, act, passNight, SOIL } from '../rules.js';
import { createBeds } from '../bedsView.js';
import { loadWalkIn } from '../walkIn.js';

const ui = LAB.plot;
const still = { x: 0, z: 0 };

function sample() {
  const P = makePlot();
  P.plots = [{ x: 0, z: 0 }];
  P.bed = BED.site.map(([x, , z]) => ({ x, z, plot: 0 }));
  const g = newGame(P);
  function reset() {
    const seed = g.seed;
    Object.assign(g, newGame(P), { seed });
    for (const b of g.bed) b.s = SOIL.tilled;
  }
  reset();
  return { P, g, reset };
}

function marker(root) {
  const ring = new Mesh(new RingGeometry(0.14, 0.16, 48), new MeshBasicMaterial({ color: ui.ring }));
  ring.rotation.x = -Math.PI / 2;
  root.add(ring);
  return i => {
    ring.position.fromArray(BED.site[i]);
    ring.position.y += 0.025;
  };
}

function approach(hero, goal, dt) {
  const x = goal.x - hero.at.x, z = goal.z - hero.at.z;
  const distance = Math.hypot(x, z);
  if (distance < 0.001) return true;
  hero.move({ x: x / distance, z: z / distance }, Math.min(dt, distance / RULE.walk), 1);
  return false;
}

function home(player) {
  Object.assign(player.hero.at, { x: -0.48, z: 0.87 });
  player.hero.yaw = Math.PI / 2;
  player.hero.update(0);
}

export function labPlot(scene, player, choices, find) {
  const { P, g, reset } = sample();
  const root = new Group(), mark = marker(root);
  root.visible = false;
  scene.add(root);
  const action = find('#work'), night = find('#night'), restart = find('#reset');
  const status = find('#soil'), message = find('#notice');
  let i = ui.start;
  const target = () => ({ ...P.bed[i], kind: 'bed', i, r: 0 });
  const goal = () => ({ x: target().x, z: target().z + Math.sign(target().z) * ui.reach });
  const offer = () => offerAt(g, [target()], goal(), target().z > 0 ? Math.PI : 0);
  const lock = value => {
    for (const button of document.querySelectorAll('nav button, #choose, #retry, #plot button')) button.disabled = value;
  };
  function update(note = '') {
    state.beds?.update();
    mark(i);
    g.can = RULE.canFull;
    g.bag[CROP[g.seed].seed] = 1;
    const b = g.bed[i], next = offer();
    const stage = b.crop ? ui.stage + ' ' + b.stage + '/' + RULE.ripe : ui.empty;
    status.textContent = [LAB.plants[b.crop ?? g.seed], stage, b.wet ? ui.wet : ui.dry].join(' · ');
    message.textContent = note;
    action.textContent = !state.beds ? ui.loading : next ? LAB.poses[next.anim] : ui.night;
    night.hidden = !b.crop || b.wet || b.stage >= RULE.ripe;
    if (state.pending) return;
    action.disabled = !state.beds || !!next?.stop;
    for (const button of find('#seeds').children) button.disabled = !!b.crop;
  }
  const state = { P, g, root, player, update, lock, offer, goal, message, action, site: () => g.bed[i] };
  const { open, work, sleep, tick } = trial(state);
  const tap = pickSite(state, index => { i = index; update(); });
  choices(find('#seeds'), Object.keys(CROP).map(key => [key, LAB.plants[key]]), key => {
    g.seed = key;
    update();
  })(g.seed);
  night.textContent = ui.night;
  restart.textContent = ui.reset;
  night.addEventListener('click', sleep);
  action.addEventListener('click', work);
  restart.addEventListener('click', () => { reset(); i = ui.start; home(player); update(); });
  return { open, tick, tap, close() { root.visible = false; } };
}

function trial(state) {
  const { P, g, root, player, update, lock, offer, goal, message, action } = state;
  let loading = false;
  async function open() {
    root.visible = true;
    home(player);
    if (loading) return;
    update();
    if (state.beds) return;
    loading = true;
    try {
      const model = await loadWalkIn(ui.file);
      state.beds = createBeds(root, P, g, player.art, player.material, model);
      update();
    } catch {
      action.textContent = ui.error;
      action.disabled = false;
    } finally { loading = false; }
  }
  function sleep() {
    const dry = !state.site().wet;
    passNight(g);
    update(dry ? ui.missed : '');
  }
  function work() {
    if (state.pending) return;
    if (!state.beds) return open();
    const job = offer();
    if (!job) return sleep();
    state.pending = job;
    lock(true);
    message.textContent = '';
  }
  function tick(dt) {
    const { hero } = player;
    if (!state.pending || hero.busy) hero.move(still, dt, 1);
    else if (approach(hero, goal(), dt)) hero.start(state.pending, () => {
      act(g, P, state.pending);
      update(state.pending.anim === 'pull' ? ui.picked : '');
    });
    const working = hero.busy;
    hero.update(dt);
    if (!working || hero.busy) return;
    state.pending = null;
    lock(false);
    update(message.textContent);
  }
  return { open, work, sleep, tick };
}

function pickSite(state, select) {
  return function tap(point, camera) {
    if (state.pending || !state.beds) return;
    const distances = BED.site.map(site => {
      const v = new Vector3(...site).project(camera);
      return Math.hypot((point.x - v.x) * camera.aspect, point.y - v.y);
    });
    if (Math.min(...distances) > 0.23) return;
    select(distances.indexOf(Math.min(...distances)));
  };
}
