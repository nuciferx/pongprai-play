// playIcons.js — รูปเส้นบนปุ่มมือถือ (ปุ่มไม่มีตัวหนังสือ) : วงล้อ โล่ ถอย กำปั้น ตกลง
const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = Object.freeze({
  wheel: line('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>'),
  guard: line('<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>'),
  dodge: line('<path d="M19 12H6M11 6l-6 6 6 6"/>'),
  fist: line('<path d="M5 11V8.5a1.7 1.7 0 0 1 3.4 0V7a1.7 1.7 0 0 1 3.4 0v0a1.7 1.7 0 0 1 3.4 0v1.2a1.7 1.7 0 0 1 3.4 0V14c0 3.6-2.6 6-6.4 6S5 17.8 5 14z"/><path d="M8.4 8.5V11M11.8 7v4M15.2 8v3M5 13h6a1.8 1.8 0 0 0 0-3.6"/>'),
  hand: line('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.500a1.500 1.500 0 0 1 3 0V13M17 9.500a1.500 1.500 0 0 1 3 0V14c0 4-2.500 7-6.500 7-3 0-4.500-1.300-6-3.800L4.600 13.800a1.500 1.500 0 0 1 2.500-1.600L8 13.500"/>'),
  ok: line('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
});
