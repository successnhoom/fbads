import { test } from "node:test";
import assert from "node:assert/strict";
import { guessStrategy, launchBoost, planBoost, STRATEGIES, type BoostRequest } from "../lib/ai/boost";
import { DemoMetaClient } from "../lib/meta/demo";
import { MetaClient } from "../lib/meta/client";

const base: BoostRequest = { strategy: "auto", postId: "p_1", pageId: "p", postMessage: "โปรเครื่องครัว", postType: "photo", dailyBudget: 100, days: 7, goal: "", countries: ["TH"], linkUrl: "" };

test("เดาวิธียิงจากเป้าหมายที่พิมพ์ (ทางสำรองเมื่อไม่มี AI)", () => {
  assert.equal(guessStrategy("อยากให้คนทักแชทมาสั่งซื้อ", false), "messages");
  assert.equal(guessStrategy("อยากให้คนในเชียงใหม่รู้จักร้าน", false), "reach");
  assert.equal(guessStrategy("อยากได้ยอดไลก์และแชร์", false), "engagement");
  assert.equal(guessStrategy("อยากให้คนคลิกเข้าเว็บ", true), "traffic");
  assert.equal(guessStrategy("อยากให้คนดูคลิป", false, "video"), "video_views");
});

test("แผนที่ไม่มี AI: เป้ากว้าง อายุเริ่ม 20 ในไทย และเตือนเมื่องบต่ำกว่าขั้นต่ำ", async () => {
  const plan = await planBoost(new DemoMetaClient(), { ...base, goal: "อยากให้คนทักแชท", dailyBudget: 20 }, { currency: "THB", minDailyBudget: 40, useAI: false });
  assert.equal(plan.strategy, "messages");
  assert.equal(plan.byAI, false);
  assert.equal((plan.targeting as { age_min: number }).age_min, 20); // ไทยยิงต่ำกว่า 20 ปีไม่ได้
  assert.deepEqual((plan.targeting as { targeting_automation: unknown }).targeting_automation, { advantage_audience: 1 });
  assert.ok(plan.warnings.some((w) => /ต่ำกว่าขั้นต่ำ/.test(w)));
});

test("สร้างจริง: ส่งค่าของ Meta ตามวิธียิง และแนบโพสต์เดิมเป็นครีเอทีฟ", async () => {
  const calls: Array<{ fn: string; p: Record<string, unknown> }> = [];
  class Spy extends MetaClient {
    constructor() { super("x"); }
    override async createCampaign(_a: string, p: Record<string, unknown>) { calls.push({ fn: "campaign", p }); return { id: "c1" }; }
    override async createAdSet(_a: string, p: Record<string, unknown>) { calls.push({ fn: "adset", p }); return { id: "as1" }; }
    override async createPostCreative(_a: string, p: Record<string, unknown>) { calls.push({ fn: "creative", p }); return { id: "cr1" }; }
    override async createAd(_a: string, p: Record<string, unknown>) { calls.push({ fn: "ad", p }); return { id: "ad1" }; }
  }
  const req = { ...base, goal: "อยากให้คนทักแชท" };
  const plan = await planBoost(new DemoMetaClient(), req, { currency: "THB", minDailyBudget: 40, useAI: false });
  const r = await launchBoost(new Spy() as unknown as MetaClient, { accountId: "act_1", currency: "THB", req, plan, status: "PAUSED" });
  assert.deepEqual([r.campaignId, r.adsetId, r.creativeId, r.adId, r.status], ["c1", "as1", "cr1", "ad1", "PAUSED"]);
  const by = Object.fromEntries(calls.map((c) => [c.fn, c.p]));
  assert.equal(by.campaign.objective, STRATEGIES.messages.objective);
  assert.equal(by.campaign.status, "PAUSED");
  assert.equal(by.adset.optimizationGoal, "CONVERSATIONS");
  assert.equal(by.adset.destinationType, "MESSENGER");
  assert.equal(by.adset.dailyBudget, 100);
  assert.deepEqual(by.adset.promotedObject, { page_id: "p" });
  assert.ok(typeof by.adset.endTime === "string");
  assert.equal(by.creative.objectStoryId, "p_1");
  assert.equal(by.creative.callToAction, "MESSAGE_PAGE");
  assert.equal(by.creative.messenger, true);
  assert.equal(by.ad.status, "PAUSED");
});

test("ขอยิงเข้าเว็บแต่ไม่มีลิงก์ → เปลี่ยนเป็นวิธีที่ทำได้จริงพร้อมคำเตือน", async () => {
  const plan = await planBoost(new DemoMetaClient(), { ...base, goal: "อยากให้คนดูคลิป", postType: "photo" }, { currency: "THB", minDailyBudget: 40, useAI: false });
  assert.notEqual(plan.strategy, "video_views");
});

import { rankPosts } from "../lib/boost-score";
test("จัดอันดับโพสต์: ตัวที่คนตอบรับเกิน 2 เท่าของค่ากลางได้ป้ายแนะนำ โพสต์นิ่งได้ป้ายอ่อน", () => {
  const mk = (id: string, likes: number, comments: number, shares: number) => ({ id, pageId: "p", message: id, likes, comments, shares });
  const r = rankPosts([mk("a", 10, 1, 0), mk("b", 300, 40, 30), mk("c", 12, 2, 1), mk("d", 0, 0, 0), mk("e", 15, 1, 0)]);
  assert.equal(r[0].id, "b");
  assert.equal(r[0].tier, "top");
  assert.match(r[0].reason, /แชร์เยอะ/);
  assert.equal(r.find((x) => x.id === "d")!.tier, "weak");
  assert.equal(r.find((x) => x.id === "c")!.tier, "normal");
  // โพสต์น้อยกว่า 3 ไม่ตัดสินว่าตัวไหนเด่น
  assert.equal(rankPosts([mk("x", 100, 0, 0), mk("y", 1, 0, 0)])[0].tier, "normal");
});

test("ปิด Advantage+ เมื่อจำกัดอายุเกินที่ Meta ยอม", async () => {
  const { normalizeTargeting } = await import("../lib/meta/types");
  const adv = { advantage_audience: 1 as const };
  assert.equal(normalizeTargeting({ age_min: 20, age_max: 65, targeting_automation: adv }).targeting_automation.advantage_audience, 1);
  assert.equal(normalizeTargeting({ age_min: 20, age_max: 45, targeting_automation: adv }).targeting_automation.advantage_audience, 0);
  assert.equal(normalizeTargeting({ age_min: 30, age_max: 65, targeting_automation: adv }).targeting_automation.advantage_audience, 0);
  assert.equal(normalizeTargeting<{ age_min: number; age_max: number; targeting_automation?: { advantage_audience: 0 | 1 } }>({ age_min: 30, age_max: 40 }).targeting_automation, undefined);
});

test("ผู้ใช้เลือกจุดประสงค์เองได้ และระบบไม่เปลี่ยนให้เงียบ ๆ", async () => {
  const { strategyBlocker } = await import("../lib/ai/boost");
  const client = new DemoMetaClient();
  const base = { postId: "1_2", pageId: "1", postMessage: "x", dailyBudget: 100, days: 7, goal: "", countries: ["TH"], strategy: "auto", linkUrl: "" } as unknown as BoostRequest;
  const reach = await planBoost(client, { ...base, strategy: "reach" }, { currency: "THB", minDailyBudget: 40, useAI: false });
  assert.equal(reach.strategy, "reach");
  const likes = await planBoost(client, { ...base, strategy: "page_likes", goal: "อยากให้คนทักแชท" }, { currency: "THB", minDailyBudget: 40, useAI: false });
  assert.equal(likes.strategy, "page_likes");
  await assert.rejects(planBoost(client, { ...base, strategy: "traffic" }, { currency: "THB", minDailyBudget: 40, useAI: false }), /ลิงก์/);
  await assert.rejects(planBoost(client, { ...base, strategy: "video_views", postType: "photo" }, { currency: "THB", minDailyBudget: 40, useAI: false }), /วิดีโอ/);
  await assert.rejects(planBoost(client, { ...base, strategy: "pixel_lead", linkUrl: "https://a.co/x" }, { currency: "THB", minDailyBudget: 40, useAI: false }), /พิกเซล/);
  await assert.rejects(planBoost(client, base, { currency: "THB", minDailyBudget: 40, useAI: false }), /เลือกจุดประสงค์/);
  assert.equal(strategyBlocker("pixel_lead", { linkUrl: "https://a.co/x", pixelId: "1559826026041394" }), undefined);
  for (const k of Object.keys(STRATEGIES) as Array<keyof typeof STRATEGIES>) assert.ok(STRATEGIES[k].objective.startsWith("OUTCOME_") && STRATEGIES[k].desc.length > 10, k);
});
