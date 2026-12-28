import { AmbientLight, DirectionalLight, Fog, Mesh, MeshStandardMaterial,
  PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { labLand } from './labLand.js';
import { labPlot } from './labPlot.js';
import { labShelf } from './labShelf.js';
import { LAB } from '../config.js';
import { castPicker, labCast, lineupView } from './labCast.js';
import { labDrive } from './labDrive.js';
import { labCamera } from './labCamera.js';

const find = selector => document.querySelector(selector);
const canvas = find('canvas');
const pressed = 'aria-pressed';

function choices(container, entries, change) {
  const buttons = new Map();
  function select(key) {
    for (const [value, button] of buttons) button.setAttribute(pressed, value === key);
    if (buttons.has(key)) change(key);
  }
  for (const [key, label] of entries) {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => select(key));
    container.append(button);
    buttons.set(key, button);
  }
  return select;
}

function controls(player, view, drive) {
  const state = { playing: true, speed: 1 };
  const toggle = find('#toggle');
  toggle.textContent = LAB.pause;
  toggle.addEventListener('click', () => {
    state.playing = !state.playing;
    toggle.textContent = state.playing ? LAB.pause : LAB.play;
  });
  const poses = Object.entries(LAB.poses);
  const pose = choices(find('#poses'), poses, key => {
    state.pose = key;
    player.select(key);
    find('#current').textContent = LAB.poses[key];
    state.playing = true;
    toggle.textContent = LAB.pause;
  });
  pose(poses[0][0]);
  choices(find('#speed'), LAB.speeds, speed => { state.speed = speed; })(state.speed);
  const mode = driveControls(player, drive, state);
  const angle = choices(find('#views'), Object.entries(LAB.views), key => view.preset(LAB.angles[key]));
  function refresh() {
    poses.forEach(([key], i) => { find('#poses').children[i].disabled = !player.has(key); });
    find('#run').disabled = !player.has('run');
    find('#mode').firstElementChild.disabled = player.lineup;
    find('#views').hidden = player.lineup;
    if (!player.has(state.pose)) pose('idle');
    else if (!state.playing) pose(state.pose);
    if (player.lineup) find('#mode').lastElementChild.click();
    mode(drive.active());
    if (drive.active()) state.status('idle');
  }
  return { state, angle, refresh, mode };
}

function driveControls(player, drive, state) {
  const hint = find('small'), original = hint.textContent;
  const actions = find('#actions');
  const current = find('#current');
  const entries = Object.entries(LAB.poses).filter(([key]) => player.actions.includes(key));
  choices(actions, entries, player.perform);
  let last;
  state.status = key => {
    if (key === last) return;
    last = key;
    current.textContent = LAB.poses[key];
    entries.forEach(([pose], i) => {
      actions.children[i].disabled = !!player.hero.busy || !player.has(pose);
      actions.children[i].setAttribute(pressed, pose === key);
    });
  };
  function mode(active) {
    drive.enable(active);
    actions.hidden = find('#pad').hidden = !active;
    find('#preview').hidden = active;
    hint.hidden = player.lineup;
    hint.textContent = active ? (matchMedia('(pointer: coarse)').matches ? LAB.driveHint : LAB.keyHint) : original;
    last = null;
    if (active) return;
    player.select(state.pose);
    current.textContent = LAB.poses[state.pose];
  }
  choices(find('#mode'), LAB.modes, active => {
    state.driving = active;
    mode(active);
  })(true);
  return mode;
}

function stage(renderer) {
  const scene = new Scene();
  renderer.setClearColor(LAB.sky);
  renderer.shadowMap.enabled = true;
  const sun = new DirectionalLight(0xfff6df, 2.2);
  sun.position.set(2, 4, 3);
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0002;
  sun.castShadow = true;
  const floor = new Mesh(new PlaneGeometry(240, 240), new MeshStandardMaterial({ color: LAB.floor }));
  floor.rotation.x = -Math.PI / 2;
  floor.name = 'studioFloor';
  floor.receiveShadow = true;
  scene.fog = new Fog(LAB.sky, 3.5, 10);
  scene.add(new AmbientLight(0xffffff, 1.6), sun, sun.target, floor);
  return { scene, sun };
}

function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, LAB.pixelRatio));
  const { scene, sun } = stage(renderer);
  const player = labCast(scene);
  find('aside').inert = true;
  let refresh;
  castPicker(player, () => {
    refresh ??= run(renderer, scene, sun, player);
    refresh();
    find('aside').inert = false;
  });
}

function gardenTabs(scene, player, ui, row, drive, sun) {
  const tabs = document.querySelectorAll('nav button');
  let active;
  const view = labCamera(canvas, () => {}, () => !!active, point => active.tap(point, view.camera), LAB.gardenZoom);
  const plot = labPlot(scene, player, choices, find);
  const shelf = labShelf(scene, player, choices, find, view);
  const land = labLand({ scene, player, choices, find, view, drive, sun });
  tabs[3].textContent = LAB.land.title;
  const modes = [null, plot, shelf, land];
  function enter(index) {
    active?.close();
    if (active) player.solo(false);
    active = modes[index];
    scene.getObjectByName('studioFloor').position.y = active === shelf ? -LAB.shelf.depth : 0;
    tabs.forEach((button, i) => button.setAttribute(pressed, index === i));
    ['#modes', '#plot', '#shelf', '#land'].forEach((id, i) => { find(id).hidden = i !== index; });
    find('#lineup').hidden = !!active;
    find('#choose').hidden = active === shelf;
    ui.mode(!active && ui.state.driving);
    row.enable(!!active || player.lineup);
    if (!active) return;
    find('small').hidden = false;
    if (active !== land) find('small').textContent = active === plot ? LAB.plot.hint : LAB.shelf.hint;
    find('#current').textContent = active === plot && player.lineup ? LAB.heroes[0][1] : tabs[index].textContent;
    if (active === plot) view.preset(LAB.plot.view);
    active.open(player.solo(true));
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => {
    if (active !== modes[i]) enter(i);
  }));
  return {
    resize(w, h) { view.resize(w, h); shelf.resize(); },
    refresh() { ui.refresh(); enter(active ? modes.indexOf(active) : 0); },
    tick(dt) { active?.tick(dt); return active && view.camera; },
    active: () => !!active,
  };
}

function run(renderer, scene, sun, player) {
  const drive = labDrive(renderer, scene, player, sun);
  const row = lineupView(sun, scene);
  const view = labCamera(canvas, () => angle(null), () => !garden.active() && !drive.active() && !player.lineup);
  const ui = controls(player, view, drive);
  const { state, angle } = ui;
  const garden = gardenTabs(scene, player, ui, row, drive, sun);
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    view.resize(w, h);
    drive.resize(w, h);
    garden.resize(w, h);
    row.resize(w / h);
  }).observe(canvas);

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.max(0, Math.min(LAB.maxStep, (now - last) / 1000));
    last = now;
    const camera = garden.tick(dt);
    if (camera) return renderer.render(scene, camera);
    if (drive.active()) state.status(drive.tick(dt));
    else if (state.playing) player.tick(dt * state.speed);
    renderer.render(scene, drive.active() ? drive.camera : player.lineup ? row.camera : view.camera);
  });
  return garden.refresh;
}

start();
