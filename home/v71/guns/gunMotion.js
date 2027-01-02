// gunMotion.js — จากสถานะกติกา (gunRules.view) เป็นท่าและระยะชิ้นที่ขยับ ณ เฟรมนี้ : ท่าไหน มือไปจุดไหน ลำเลื่อน ปั๊ม สาย ซองกระสุนอยู่ตรงไหน · ไม่รู้จัก three
import { BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';
import { KICK, POSE, STEP_POSE } from './configGunPose.js';
import { MOVES } from './configGunMoves.js';

const ease = (k) => k * k * (3 - 2 * k), clamp = (v) => Math.max(0, Math.min(1, v)), bump = (k) => Math.sin(Math.PI * clamp(k));

export function createGunMotion() {
  const s = { kick: 0, snap: 0, wave: 0, t: 0, since: 99 };
  /** เลือกท่าและมือตามขั้นบรรจุ */
  function stance(v) {
    const set = POSE[v.id], plan = v.step ? STEP_POSE[v.id][v.step.id] : null, name = plan?.pose ?? (v.aiming ? 'aim' : 'rest'), pose = set[name];
    let { l, r } = pose;
    if (plan) { l = plan.l ?? l; r = plan.r ?? r; if (plan.then && v.step.k > plan.then[0]) l = plan.then[1]; }
    return { name, pose, l, r };
  }
  /** คลิปที่ลำตัวเล่นอยู่ [ชื่อ, วินาที] | null = ท่าถือเดินปกติ */
  function move(v) {
    const set = MOVES[v.id], plan = v.step && set.steps[v.step.id], along = ([clip, a, b], k) => [clip, a + (b - a) * k];
    if (set.shot && s.id === v.id && s.since < set.shot[1]) return [set.shot[0], s.since];
    if (plan) return along(plan, v.step.k);
    if (!v.aiming) return null;
    return set.draw ? along(set.draw, v.shape?.style === 'draw' ? v.shape.k : 0) : [set.aim, s.t];
  }
  /** ชิ้นที่ขยับ 0..1 */
  const PARTS = {
    [PISTOL](v) {
      const id = v.step?.id, k = v.step?.k ?? 0, empty = v.loaded === 0;
      return { slide: id === 'rack' ? bump(k * 1.1) : empty ? 1 : s.snap, mag: id === 'out' ? { out: ease(k), show: k < 0.96 } : id === 'fetch' ? { hand: true, show: k > 0.75 } : id === 'in' ? { hand: true, show: true } : { show: true } };
    },
    [SHOTGUN](v) { const id = v.step?.id, k = v.step?.k ?? 0; return { pump: id === 'rack' ? bump(k) : 0, shell: id === 'tip' ? k > 0.8 : id === 'shell' && (k < 0.5 || k > 0.85) }; },
    [BOW](v) { const id = v.step?.id; return { draw: v.shape?.style === 'draw' ? ease(v.shape.k) : 0, wave: s.snap * Math.sin(s.t * 70) * 0.07, missile: id === 'nock' ? 'hand' : v.loaded ? 'seat' : null }; },
    [CROSSBOW](v) { const id = v.step?.id, k = v.step?.k ?? 0; return { cock: id === 'pull' ? ease(k) : v.cocked ? 1 : 0, rope: id === 'foot' ? k > 0.6 : id === 'pull', missile: id === 'bolt' ? 'hand' : v.loaded ? 'seat' : null, wave: 0 }; },
  };
  return {
    shot(id) { s.kick = 1; s.snap = 1; s.id = id; s.since = 0; },
    update(v, dt) {
      s.t += dt; s.since += dt; s.kick *= Math.exp(-KICK[v.id].calm * dt); s.snap *= Math.exp(-(v.id === BOW ? 7 : 26) * dt);
      return { ...stance(v), move: move(v), hold: MOVES[v.id].hold, ...PARTS[v.id](v), kick: s.kick };
    },
  };
}
