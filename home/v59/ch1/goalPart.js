// goalPart.js — ชิ้นส่วนเป้าหมาย : ลูกศรชี้ขั้นถัดไปของบท (ตารางอยู่ใน goalRules.js)
import { stepPoint } from './goalRules.js';

export const goalPart = () => ({ id: 'goal', goal: (g, S, at) => stepPoint(g, S, at) });
