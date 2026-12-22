import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPolicy, detectVertical } from "../lib/policy/rules";
import { structureHealth } from "../lib/automation/andromeda";
import { boostPolicy } from "../lib/ai/boost";
import { emptyMetrics } from "../lib/meta/insights";
import type { EntityWithMetrics } from "../lib/meta/types";

const rules = (t: string, v?: Parameters<typeof checkPolicy>[1]) => checkPolicy(t, v).findings.map((f) => f.rule);

test("ข้อความขายของทั่วไปผ่าน", () => {
  const r = checkPolicy("ไฟฉายจิ๋ว สว่างมาก ชาร์จ USB ได้ ราคา 199 บาท ส่งฟรี กดดูในลิงก์ได้เลย");
  assert.equal(r.verdict, "pass");
  assert.equal(r.vertical, "general");
});

test("การพนันถูกบล็อก รวมถึงที่สะกดเลี่ยง ซึ่งนับเป็นการหลบระบบตรวจ", () => {
  assert.equal(checkPolicy("เว็บตรง สล็อต ฝากถอนออโต้ เครดิตฟรี").verdict, "block");
  const sneaky = checkPolicy("บ.า.ค.า.ร่.า ออนไลน์ สมัครวันนี้ c@sin0 แจกโบนัส");
  assert.equal(sneaky.verdict, "block");
  assert.ok(sneaky.findings.some((f) => f.rule === "evasion"));
  assert.equal(sneaky.vertical, "restricted");
});

test("สายสุขภาพ: อ้างรักษาโรคถูกบล็อก ผลลัพธ์เกินจริงและก่อน-หลังถูกเตือน", () => {
  assert.equal(checkPolicy("สมุนไพรตัวนี้รักษาเบาหวานหายขาด ไม่ต้องกินยา").verdict, "block");
  const r = checkPolicy("อาหารเสริมลดน้ำหนัก ลด 10 กิโล ใน 7 วัน ดูรีวิวก่อน-หลังได้เลย");
  assert.equal(r.vertical, "health");
  assert.equal(r.verdict, "warn");
  assert.deepEqual(["before_after", "unrealistic_result"].every((x) => r.findings.some((f) => f.rule === x)), true);
});

test("สายคลินิก: ระบุลักษณะส่วนตัวและชื่อยาถูกเตือน", () => {
  const r = checkPolicy("คุณเป็นสิวใช่ไหม มาฉีดโบท็อกที่คลินิกเรา หมอมือ 1 ของเชียงใหม่");
  assert.equal(r.vertical, "clinic");
  assert.ok(rules("คุณเป็นสิวใช่ไหม มาฉีดโบท็อกที่คลินิกเรา").includes("personal_attributes"));
  assert.ok(r.findings.some((f) => f.rule === "rx_brand"));
  assert.ok(r.checklist.some((c) => c.includes("ฆสพ")));
});

test("สายเกมและการเงิน", () => {
  assert.equal(detectVertical("เติมเกม ROV ราคาถูก"), "game");
  assert.equal(checkPolicy("เติมเกม ROV ราคาถูก ได้ของไว").verdict, "pass");
  assert.ok(rules("เล่นเกมได้เงินจริง ถอนเข้าวอลเล็ท").includes("real_money_game"));
  assert.equal(checkPolicy("เงินด่วน อนุมัติ 100% ไม่เช็คบูโร").verdict, "block");
  assert.equal(checkPolicy("ลงทุน 1000 ได้ 5000 ปันผลทุกวัน").verdict, "block");
});

test("ยิงแอดจากโพสต์ตรวจทั้งข้อความโพสต์และเป้าหมายที่พิมพ์", () => {
  assert.equal(boostPolicy({ postMessage: "โปรใหม่", goal: "ให้คนสมัครเว็บพนัน" }).verdict, "block");
  assert.equal(boostPolicy({ postMessage: "แปรงขัดไฟฟ้า 5 หัว", goal: "อยากให้คนคลิกลิงก์" }).verdict, "pass");
});

function ent(id: string, level: "ad" | "adset", o: Partial<EntityWithMetrics> & { spend?: number; results?: number; frequency?: number } = {}): EntityWithMetrics {
  return { id, name: id, level, status: "ACTIVE", effectiveStatus: "ACTIVE", ...o, metrics: { ...emptyMetrics("purchase"), spend: o.spend ?? 700, results: o.results ?? 10, frequency: o.frequency ?? 1.5 } };
}

test("โครงสร้าง Andromeda: ชุดที่มีโฆษณาชิ้นเดียว ชุดที่ซอยเกิน และครีเอทีฟล้า ถูกหักคะแนน", () => {
  const good = structureHealth([ent("s1", "adset", { campaignId: "c1", results: 80 })], [ent("a1", "ad", { adsetId: "s1" }), ent("a2", "ad", { adsetId: "s1" }), ent("a3", "ad", { adsetId: "s1" })], 7);
  assert.equal(good.score, 100);
  assert.equal(good.findings[0].level, "good");
  const bad = structureHealth(
    [ent("s1", "adset", { campaignId: "c1", results: 5 }), ent("s2", "adset", { campaignId: "c1", results: 4 })],
    [ent("a1", "ad", { adsetId: "s1", frequency: 4 }), ent("a2", "ad", { adsetId: "s2" })], 7);
  assert.ok(bad.score < 50);
  assert.equal(bad.findings.length, 3);
  assert.equal(structureHealth([], [], 7).score, 0);
});
