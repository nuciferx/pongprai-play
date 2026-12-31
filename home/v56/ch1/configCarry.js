// configCarry.js — กระต่ายทั้งตัวหิ้วข้างตัว : ไฟล์โมเดล จุดแขวน และการแกว่ง · โมเดลเป็นหน่วยเกมแล้ว จุดแขวนที่ศูนย์ ตัวห้อย -y หลังหัน +z
import { PACK_SEAT } from '../configPackFit.js';

export const CARRY_ITEM = 'rabbit';
export const CARRY_VIEW = Object.freeze({
  file: './models/rabbit_carried.glb', root: 'rabbit_carried', warn: 'โหลดกระต่ายหิ้วไม่ได้ เล่นต่อโดยไม่เห็น',
  bone: PACK_SEAT, at: Object.freeze([-0.115, 0.514, -0.091]),   // ปลายคานกลางของเป้โครงไม้ด้านขวา ในพื้นที่ตัวละครท่ายืนพัก (มีดอยู่สะโพกซ้าย)
  byPack: Object.freeze({ recon: Object.freeze({ at: Object.freeze([-0.02, 0.6, -0.168]), turn: Math.PI }), sling: Object.freeze({ at: Object.freeze([-0.03, 0.6, -0.1]), turn: Math.PI }) }),   // ห่อผ้าไม่มีคาน : แขวนที่สายผ้ากลางหลัง
  turn: -Math.PI / 2,                                       // หลังกระต่ายหันออกนอกตัว
  lean: Object.freeze({ out: 0.1, back: 0.12, step: 0.1, rate: 7.5 }),   // rad : เอนออกนอกตัว · เอนหลังตอนเดิน · แกว่งตามก้าว · ก้าวต่อวินาที (rad)
});
