// mode.js — คำถามพื้นฐานที่ทุกระบบใช้ร่วมกัน : บทไหน มีบ้านไหม มีเครื่องมือชิ้นนี้ไหม · ตรรกะล้วน
import { MODE } from './configSave.js';

export const isChapter = (g) => g?.mode === MODE.chapter;
/** วันของระบบที่เริ่มใหม่ทุกเช้า (ของงอก กองขยะ โควตา สัตว์) : บทที่ 1 g.day เปลี่ยนตอนเที่ยงคืน แต่วันใหม่ของระบบพวกนี้เริ่มตอนเช้า · ห้ามใช้ g.day ตรง ๆ */
export const dayOf = (g) => (isChapter(g) ? g.dawned : g.day);
export const hasHome = (g) => g?.home !== false;
/** g.tools ไม่มี (สถานะจำลองเก่า) = มีครบแบบเกมเดิม */
export const hasTool = (g, id) => !g?.tools || !!g.tools[id];
