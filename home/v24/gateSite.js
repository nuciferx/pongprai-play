import { GATE, make } from './gatePlan.js';
import { scenes } from './gateArt.js';
import { gateRailRig, gateRoadRig } from './gateRigs.js';

export const SITE = {
  id: GATE.id, view: GATE.view, make, scenes, rigs: { gate_road: gateRoadRig, gate_rail: gateRailRig },
  hello: '«กำแพงเหล็กกับหอยามของ Ravenmouth อยู่ตรงหน้าแล้ว แต่ทางเกวียนจมโคลนและประตูใหญ่ยังปิดสนิท»',
};
