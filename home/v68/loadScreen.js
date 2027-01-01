// loadScreen.js — หน้าโหลด : ความคืบหน้าจริง ปุ่มเริ่มเกม และกักเฟรมกับคีย์จนกว่าม่านจะเปิด · ตรรกะอยู่บน ส่วนที่แตะ DOM อยู่ล่าง
// ใช้ : loader.start() ใน boot.js → done()/part() ตามขั้น → hud.ready() เรียก loader.reveal()
import { LOAD_ASK, LOAD_STEPS, LOAD_TEXT, LOAD_TIME, LOAD_TIPS, STEP_TEXT } from './configLoad.js';

/* ---------- ตรรกะ ---------- */
/** parts = { ขั้น: 0..1 } → ส่วนของแถบ 0..1 */
export const progressOf = (parts) => Object.entries(LOAD_STEPS).reduce((sum, [id, w]) => sum + w * Math.min(1, Math.max(0, parts[id] ?? 0)), 0);
/** ขั้นแรกที่ยังไม่ครบ = สิ่งที่กำลังทำ */
export const currentStep = (parts) => Object.keys(LOAD_STEPS).find((id) => (parts[id] ?? 0) < 1) ?? null;
/** เข้าเกมเองโดยไม่ต้องกดปุ่มไหม */
export function autoEnter(search, { webdriver = false, travelled = false } = {}) {
  if (travelled) return true;
  const ask = new URLSearchParams(search);
  if (ask.get(LOAD_ASK.press) === LOAD_ASK.on) return false;
  return webdriver || ask.get(LOAD_ASK.auto) === LOAD_ASK.on;
}

/* ---------- หน้าจอ ---------- */
const $ = (id) => globalThis.document?.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { parts: {}, shown: 0, pending: () => false, hasSave: false };
const failed = () => $('load')?.dataset.state === 'fail';
const travelled = () => { try { return sessionStorage.getItem(LOAD_ASK.travel) === LOAD_ASK.on; } catch { return false; } };
function flag(on) { try { if (on) sessionStorage.setItem(LOAD_ASK.travel, LOAD_ASK.on); else sessionStorage.removeItem(LOAD_ASK.travel); } catch { /* ที่เก็บถูกปิด : แค่ต้องกดปุ่มอีกครั้ง */ } }

/** แถบไม่ถอยหลัง และหยุดเมื่อโหลดพลาด */
function paint() {
  if (!$('load') || failed()) return;
  globalThis.__load?.alive();
  state.shown = Math.max(state.shown, progressOf(state.parts));
  const pct = Math.round(state.shown * 100), step = currentStep(state.parts);
  $('load-bar').setAttribute('aria-valuenow', String(pct));
  $('load-bar').firstElementChild.style.transform = `scaleX(${state.shown})`;
  $('load-step').textContent = step ? STEP_TEXT[step] : LOAD_TEXT.ready;
}
function part(id, k) { state.parts[id] = k; paint(); }
const done = (id) => part(id, 1);

/** ไฟล์ของ three (โมเดล ภาพ) ที่โหลดผ่าน manager */
function watch(manager) {
  let loaded = 0, total = 0;
  const count = (url, l, t) => { loaded = l; total = t; part('assets', t ? l / t * 0.99 : 0); };
  manager.onStart = count; manager.onProgress = count;
  state.pending = () => total > loaded;
}
/** place = ชื่อแผนที่ · tips = แสดงคำแนะนำไหม (เฉพาะบทที่ 1) · hasSave = ปุ่มเป็น "เล่นต่อ" */
function start({ place, tips, hasSave, assets }) {
  if (!$('load')) return;
  state.hasSave = hasSave;
  watch(assets);
  $('load-place').textContent = place;
  $('load-tip').textContent = tips ? LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)] : '';
  addEventListener('pagehide', () => { if ($('fade')?.classList.contains('on')) flag(true); });   // ม่านดำปิดอยู่ตอนออกจากหน้า = กำลังเดินข้ามแผนที่
  paint();
}

/** กักเฟรมของเกม : เวลาไม่เดินหลังม่าน · step() ให้เดินหนึ่งเฟรมเพื่อวาดภาพ */
function holdFrames() {
  const real = window.requestAnimationFrame.bind(window), queue = [];
  window.requestAnimationFrame = (fn) => queue.push(fn);
  return {
    step: () => new Promise((res) => real((ms) => { queue.splice(0).forEach((fn) => fn(ms)); res(); })),
    release() { window.requestAnimationFrame = real; queue.splice(0).forEach((fn) => real(fn)); },
  };
}
/** คีย์ไม่ทะลุไปถึงเกม : ไม่ preventDefault ปุ่มบนม่านจึงยังกด Enter ได้ */
function holdKeys() {
  const stop = (e) => {
    e.stopImmediatePropagation();
    const go = $('load-go');
    if (e.type === 'keydown' && e.key === 'Enter' && go && !go.hidden && e.target !== go && !e.target.closest?.('button')) go.click();
  };
  const types = ['keydown', 'keyup', 'keypress'];
  for (const t of types) addEventListener(t, stop, true);
  return () => { for (const t of types) removeEventListener(t, stop, true); };
}
async function idle() {
  const end = performance.now() + LOAD_TIME.cap;
  for (let calm = 0; calm < LOAD_TIME.calm && performance.now() < end;) { await wait(LOAD_TIME.poll); calm = state.pending() ? 0 : calm + 1; }
}
function pressed(onPress) {
  const go = $('load-go');
  go.textContent = state.hasSave ? LOAD_TEXT.resume : LOAD_TEXT.fresh;
  $('load').dataset.state = 'ready'; go.hidden = false; go.focus();
  return new Promise((res) => go.addEventListener('click', () => { onPress?.(); res(); }, { once: true }));
}
function close() {
  const root = $('load'); flag(false);
  if (navigator.webdriver && !new URLSearchParams(location.search).has(LOAD_ASK.press)) return root.remove();
  root.classList.add('out');
  setTimeout(() => root.remove(), LOAD_TIME.fade);
}
/** เรียกหลังสร้างฉากเสร็จและก่อนขอเฟรมแรก · คืนเมื่อม่านเปิด (โหลดพลาด = ไม่คืน) */
async function reveal(onPress) {
  if (!$('load')) return undefined;
  const frames = holdFrames(), freeKeys = holdKeys(), never = new Promise(() => {});
  done('scene');
  await wait(0);   // ให้ผู้เรียกขอเฟรมแรกก่อน
  await frames.step(); done('first');
  await idle(); done('assets');
  await frames.step();   // วาดอีกครั้งให้ของที่เพิ่งโหลดขึ้นภาพ
  if (failed()) return never;
  globalThis.__load?.done();
  if (!autoEnter(location.search, { webdriver: navigator.webdriver, travelled: travelled() })) await pressed(onPress);
  frames.release(); freeKeys(); close();
  return undefined;
}

export const loader = Object.freeze({ start, part, done, reveal, fail: (file) => globalThis.__load?.fail(file) });
