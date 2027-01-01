import { GARDEN, LAB, RULE } from '../config.js';
import { doJob, nextJob } from '../bedWork.js';

const ui = LAB.garden.dig;

function approach(hero, stand, dt) {
  const dx = stand.x - hero.at.x, dz = stand.z - hero.at.z;
  const distance = Math.hypot(dx, dz), step = RULE.walk * dt;
  if (distance > step) {
    hero.yaw = Math.atan2(dx, dz);
    hero.pace = 1;
    hero.speed = RULE.walk;
    hero.at.x += dx * step / distance;
    hero.at.z += dz * step / distance;
    hero.update(dt);
    return false;
  }
  hero.at.x = stand.x;
  hero.at.z = stand.z;
  hero.yaw = stand.yaw;
  hero.pace = hero.speed = 0;
  hero.update(dt);
  return true;
}

export function gardenDig(player, state, find, refresh) {
  const button = find('#digToggle'), label = find('#digStatus');
  const pending = () => state.items.find(item => item.plot && nextJob(item.plot))?.plot;
  let plot, job, working = false, paused = false, fiber = 0;

  function report() {
    const waiting = pending();
    button.disabled = !waiting;
    button.textContent = plot ? ui.stop : ui.start;
    const idle = state.items.some(item => item.plot) ? ui.done : ui.idle;
    const task = working ? ui[job.kind] + ' ' + (job.strip + 1) + '/' + GARDEN.dig.strips : ui.walk;
    const ready = paused ? ui.paused : ui.ready;
    label.textContent = ui.status(plot ? task : waiting ? ready : idle, fiber);
  }
  function advance() {
    paused = false;
    plot = pending();
    job = plot && nextJob(plot);
    working = false;
    report();
  }
  function stop() {
    if (plot) {
      paused = true;
      player.select('idle');
    }
    plot = job = null;
    working = false;
    report();
  }
  function tick(dt) {
    if (!plot) return false;
    const { hero } = player;
    if (!working && approach(hero, job.stand, dt)) {
      player.perform(job.anim, job.ms);
      working = true;
      report();
    } else if (working) {
      hero.update(dt);
      if (hero.busy) return true;
      fiber += doJob(plot).gain.fiber ?? 0;
      advance();
      refresh();
    }
    return true;
  }
  button.addEventListener('click', () => plot ? stop() : advance());
  return { tick, report, stop, reset() { fiber = 0; stop(); paused = false; } };
}
