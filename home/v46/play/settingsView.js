// settingsView.js — การ์ดพัก (คอม Esc · มือถือปุ่มเล็กมุมจอ) : เสียง เริ่มใหม่ ตั้งค่า และรายการคีย์ · ใช้ปุ่มเดิมของ hud.js ย้ายมาอยู่ที่นี่
import { PLAY_TEXT as T, SETTINGS_CARD } from './configPlay.js';
import { button, el } from './dom.js';

export function createSettings() {
  const card = el('div', 'card'), close = () => { card.hidden = true; };
  const [sound, reset, tune] = ['sound', 'reset', 'tune'].map((id) => document.getElementById(id));
  const resume = button('', close, T.resume); resume.dataset.close = '';
  const keys = el('div', 'p-keys', ...T.keys.map(([k, t]) => el('span', '', el('kbd', '', k), t)));
  card.id = 'p-settings'; card.dataset.kind = SETTINGS_CARD; card.hidden = true;
  card.append(el('div', '', el('h1', '', T.settings), el('div', 'p-menu', resume, sound, reset, tune), keys));
  reset.addEventListener('click', close);
  const gear = button('', () => { card.hidden = false; }, '☰'); gear.id = 'p-gear'; gear.setAttribute('aria-label', T.settings);
  return { card, gear, open() { card.hidden = false; resume.focus(); } };
}
