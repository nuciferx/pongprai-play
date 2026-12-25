// pageText.js — ข้อความในหน้าเว็บที่เขียนไว้สำหรับเกมเดิม เปลี่ยนเป็นของบทที่ 1 · รู้จักแค่ DOM
import { CH1_PAGE } from './configSites.js';
import { SAVE_QUERY } from './configSave.js';
import { isChapter } from './mode.js';

export function setPageText(g) {
  if (!isChapter(g)) return;
  document.body.dataset.ch = '1';   // หน้าตาเฉพาะบทที่ 1 ใน ui/theme.css
  document.title = CH1_PAGE.title;
  document.querySelector('#ask p').textContent = CH1_PAGE.reset;
  document.getElementById('dress').textContent = CH1_PAGE.gear;
  document.getElementById('tune').search = `?${SAVE_QUERY.name}=${SAVE_QUERY.chapter}`;   // หน้าตั้งค่าส่งต่อกลับมาบทเดิม
}
