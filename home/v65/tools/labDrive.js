import { Fog, GridHelper, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { LAB, RULE } from '../config.js';
import { stick, runButton } from '../hud.js';
import { createControls, followHero, gameCamera, gameFov } from '../view.js';
import { createTapMove } from '../tapMove.js';

const flat = () => 0;

function yard(scene) {
  const { limit, grass, line, axis, fog } = LAB.yard;
  const size = limit * 2;
  const lawn = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ color: grass }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = 0.001;
  lawn.receiveShadow = true;
  const grid = new GridHelper(size, size, axis, line);
  grid.position.y = 0.003;
  scene.add(lawn, grid);
  const studio = scene.fog, outdoors = new Fog(LAB.sky, ...fog);
  return active => {
    lawn.visible = grid.visible = active;
    scene.fog = active ? outdoors : studio;
  };
}

export function labDrive(renderer, scene, player, sun) {
  const camera = new PerspectiveCamera(), cam = gameCamera();
  cam.dist = LAB.yard.distance;
  const view = { renderer, scene, camera, cam };
  const show = yard(scene);
  const want = { x: 0, y: 0 };
  const tap = createTapMove(view, flat, () => []);
  const running = runButton();
  let active = false, land = false;
  stick((x, y) => Object.assign(want, { x, y }));
  const input = createControls(view, want, {
    tap(x, y) { if (active && !player.hero.busy) tap.tap(x, y); },
  }, () => active, () => active || land);
  const light = sun.position.clone();
  function enable(value) {
    if (active === value) return;
    active = value;
    tap.clear();
    show(active);
    player.drive(active);
    sun.position.copy(light);
    sun.target.position.set(0, 0, 0);
  }
  function walk(dir, dt) {
    const { hero } = player;
    hero.move(hero.busy ? { x: 0, z: 0 } : dir, dt, player.has('run') && (running() || input.running()) ? RULE.run : 1);
    hero.update(dt);
  }
  function walkLand(yaw, dt) {
    walk(input.steer(yaw), dt);
  }
  function tick(dt) {
    const { hero } = player;
    walk(tap.steer(input.steer(), hero, dt), dt);
    followHero(camera, cam, dt, hero.at, flat);
    sun.target.position.set(hero.at.x, 0, hero.at.z);
    sun.position.copy(light).add(sun.target.position);
    return hero.busy?.offer.anim ?? (hero.speed > RULE.walk ? 'run' : hero.pace > 0.05 ? 'walk' : 'idle');
  }
  function resize(w, h) {
    camera.aspect = w / h;
    camera.fov = gameFov(w, h);
    camera.updateProjectionMatrix();
  }
  return { walkLand, land(value) { land = value; }, enable, tick, resize, camera, active: () => active };
}
