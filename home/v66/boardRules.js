// boardRules.js — บอร์ดงานหน้าบ้านยาย : 3 งานเปิดทีละงาน · ส่งของ จ่ายรางวัล เลื่อนงานถัดไป ปลดคำพูดชาวเมือง · ไม่รู้จักภาพและ DOM
// สถานะ g.board = { step } : step = ลำดับงานที่เปิดอยู่ (0..) · เท่ากับจำนวนงานแล้ว = ส่งครบทุกงาน · อยู่ในเซฟผ่าน newGame/unpack ของ rules.js
import { BOARD } from './configTown.js';
import { add, gain, has, say } from './bag.js';
import { setNpcDone } from './npcTalk.js';

export const newBoard = () => ({ step: 0 });
/** เซฟเก่าไม่มี g.board หรือค่าเสีย → เริ่มงานแรก */
export function fillBoard(g) {
  const step = g.board?.step;
  g.board = { ...newBoard(), ...g.board, step: Number.isInteger(step) && step >= 0 ? Math.min(step, BOARD.jobs.length) : 0 };
}
/** งานที่เปิดอยู่ตอนนี้ (null = ครบแล้ว) */
export const jobOf = (g) => { fillIf(g); return BOARD.jobs[g.board.step] ?? null; };
const fillIf = (g) => { if (!g.board) fillBoard(g); };
/** ของที่ต้องส่งของงานปัจจุบัน : [{ id, n, have, ok }] */
export const boardNeed = (g) => Object.entries(jobOf(g)?.need ?? {}).map(([id, n]) => ({ id, n, have: has(g, id), ok: has(g, id) >= n }));
export const canSubmit = (g) => !!jobOf(g) && boardNeed(g).every((x) => x.ok);

/** ส่งงานปัจจุบัน : หักของที่ต้องส่ง จ่ายรางวัล เปิดงานถัดไป ชาวเมืองที่เกี่ยวข้องเปลี่ยนเป็นคำพูด "ทำงานให้แล้ว" */
export function submit(g) {
  const job = jobOf(g);
  if (!job) return [say(BOARD.text.allDone)];
  if (!canSubmit(g)) return [say(BOARD.text.short)];
  const out = [];
  for (const [id, n] of Object.entries(job.need)) { add(g, id, -n); out.push(gain(id, -n)); }
  for (const [id, n] of Object.entries(job.reward)) { add(g, id, n); out.push(gain(id, n)); }
  for (const npc of job.npcs) setNpcDone(g, npc);
  g.board.step += 1;
  return [{ type: 'board', step: g.board.step }, ...out, say(job.done)];
}
