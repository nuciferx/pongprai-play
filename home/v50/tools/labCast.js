import { Group, MeshStandardMaterial, OrthographicCamera } from 'three';
import { LAB } from '../config.js';
import { createPlayer, load, loadArt } from './labPose.js';

const cast = [...LAB.heroes, ...LAB.villagers];
const all = 'lineup';

function release(group) {
  group.removeFromParent();
  group.traverse(node => {
    node.skeleton?.dispose();
    node.geometry?.dispose();
  });
}

function isolate(group, actor, active) {
  group.children.forEach((slot, i) => {
    slot.visible = !active || i === 0;
    slot.position.x = active ? 0 : (i - (group.children.length - 1) / 2) * LAB.spacing;
    slot.scale.setScalar(1);
  });
  actor.garden(active);
  Object.assign(actor.hero.at, { x: 0, z: 0 });
  actor.hero.yaw = actor.hero.pace = actor.hero.speed = 0;
  actor.select('idle');
  return group.children[0];
}

export function labCast(scene) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  let art, group, actors = [], clips, driving = false;
  async function replace(key) {
    const entries = key === all ? cast : cast.filter(([id]) => id === key);
    const next = new Group(), players = [], available = [];
    try {
      art ??= await loadArt();
      for (const [id, , file] of entries) {
        const skin = await load('../' + (file ?? `npc/${id}.json`));
        if (!skin.clips?.idle || !skin.clips.walk) throw new Error(id);
        const slot = new Group();
        slot.position.x = (players.length - (entries.length - 1) / 2) * LAB.spacing;
        slot.userData.world = skin.world;
        next.add(slot);
        players.push(createPlayer(slot, art, skin, material));
        available.push(skin.clips);
      }
    } catch (error) {
      release(next);
      throw error;
    }
    if (group) release(group);
    scene.add(next);
    group = next;
    actors = players;
    clips = available;
    if (driving && actors.length === 1) actors[0].drive(true);
  }
  return {
    replace, material,
    get art() { return art; },
    land(value) { actors[0].land(value); },
    solo: active => isolate(group, actors[0], active),
    get ready() { return !!actors.length; },
    get hero() { return actors[0].hero; },
    get actions() { return actors[0].actions; },
    get lineup() { return actors.length > 1; },
    has: key => clips.every(set => !!set[key]),
    drive(active) { driving = active; actors[0].drive(active); },
    select: key => actors.forEach(actor => actor.select(key)),
    tick: dt => actors.forEach(actor => actor.tick(dt)),
    perform: (key, duration) => actors[0].perform(key, duration),
  };
}

export function castPicker(player, changed) {
  const dialog = document.querySelector('dialog'), choose = document.querySelector('#choose');
  const retry = document.querySelector('#retry'), output = document.querySelector('output');
  let pending;
  async function pick(key) {
    pending = key;
    dialog.close();
    document.querySelector('aside').inert = true;
    choose.disabled = retry.hidden = true;
    output.hidden = false;
    output.textContent = LAB.loading;
    try {
      await player.replace(key);
    } catch {
      output.textContent = LAB.error;
      retry.hidden = false;
      return;
    } finally {
      choose.disabled = false;
      if (player.ready) document.querySelector('aside').inert = false;
    }
    output.hidden = true;
    choose.textContent = player.lineup ? LAB.all : cast.find(([id]) => id === key)[1];
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', id === key);
    changed();
  }
  const buttons = new Map([[all, document.getElementById(all)]]);
  for (const [id, label, file] of cast) {
    const button = document.createElement('button');
    button.textContent = label;
    document.querySelector(file ? '#heroes' : '#villagers').append(button);
    buttons.set(id, button);
  }
  for (const [id, button] of buttons) button.addEventListener('click', () => pick(id));
  choose.addEventListener('click', () => dialog.showModal());
  retry.addEventListener('click', () => pick(pending));
  pick(LAB.skin);
}

export function lineupView(sun, scene) {
  const camera = new OrthographicCamera();
  camera.position.set(0, 8.41, 100);
  camera.lookAt(0, 0.41, 0);
  const fog = scene.fog;
  const width = cast.length * LAB.spacing;
  function resize(aspect) {
    const half = Math.max(width / 2, aspect * 0.62);
    Object.assign(camera, { left: -half, right: half, top: half / aspect, bottom: -half / aspect });
    camera.updateProjectionMatrix();
  }
  function enable(active) {
    if (active) scene.fog = null;
    else if (!scene.fog) scene.fog = fog;
    const span = active ? width / 2 : 1;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    sun.shadow.camera.updateProjectionMatrix();
  }
  return { camera, resize, enable };
}
