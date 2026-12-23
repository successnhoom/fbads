import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAdText, cleanKeyword, fitTexts, googlePolicy, planGoogleSearch, toCampaignInput, GPlanRequestSchema, GPlanSchema, HEADLINE_MAX } from "../lib/google/plan";
import { toolError } from "../lib/google/client";
import { GoogleAdsDemo } from "../lib/google/demo";

test("ข้อความโฆษณา Google: ตัดอีโมจิ เครื่องหมายซ้ำ และ ! ในพาดหัว คัดตัวที่ยาวเกินและซ้ำออก", () => {
  assert.equal(cleanAdText("ลดแรง!!! 🔥  วันนี้", true), "ลดแรง วันนี้");
  assert.equal(cleanAdText("ส่งฟรี!!", false), "ส่งฟรี!");
  const out = fitTexts(["ไฟฉายจิ๋ว", "ไฟฉายจิ๋ว", "ไฟฉายจิ๋วกันน้ำ น้ำหนักเบา ใส่กระเป๋าได้", "ดูราคา"], HEADLINE_MAX, 15, true);
  assert.deepEqual(out, ["ไฟฉายจิ๋ว", "ดูราคา"]);
  assert.equal(cleanKeyword('ไฟฉาย "จิ๋ว" +ราคา!'), "ไฟฉาย จิ๋ว ราคา");
});

test("แผนพื้นฐาน (ไม่มี AI) ใช้คำค้นจาก Google และผ่านข้อจำกัดของ RSA", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const req = GPlanRequestSchema.parse({ product: "ไฟฉายจิ๋ว", finalUrl: "https://example.com/p", dailyBudget: 20, objective: "traffic" });
  const plan = await planGoogleSearch(new GoogleAdsDemo(), "0", req, { currency: "THB" });
  assert.equal(plan.byAI, false);
  assert.ok(plan.keywords.length >= 5 && plan.keywords[0].searches === 2400);
  assert.ok(plan.headlines.length >= 3 && plan.headlines.every((h) => h.length <= 30));
  assert.ok(plan.descriptions.length >= 2 && plan.descriptions.every((d) => d.length <= 90));
  assert.ok(plan.warnings.some((w) => w.includes("คลิกต่อวัน"))); // งบ 20 เทียบราคาประมูลจริง
  assert.equal(plan.policy?.verdict, "pass");
  GPlanSchema.parse({ ...plan, policy: undefined });
  const input = toCampaignInput(req, plan, "PAUSED");
  assert.equal(input.bidding, "TARGET_SPEND");
  assert.equal(input.status, "PAUSED");
});

test("ลิงก์ต้องเป็น https และข้อความต้องห้ามถูกบล็อก", () => {
  assert.equal(GPlanRequestSchema.safeParse({ product: "x1", finalUrl: "http://a.com", dailyBudget: 10 }).success, false);
  assert.equal(googlePolicy({ headlines: ["สล็อตเว็บตรง"], descriptions: [], keywords: [] }).verdict, "block");
  assert.equal(googlePolicy({ headlines: ["ไฟฉาย"], descriptions: [], keywords: [{ text: "บาคาร่า", matchType: "PHRASE" }] }).verdict, "block");
});

test("อ่าน error จากคำตอบของ tool", () => {
  assert.equal(toolError({ success: true }), null);
  assert.match(toolError({ success: false, error: "headlines[3] exceeds maximum length" })!, /exceeds/);
  assert.match(toolError({ error: { message: "bad" }, details: "x" })!, /bad x/);
});

test("คัดคำค้นที่ไม่เกี่ยวกับสินค้าออกในแผนพื้นฐาน", async () => {
  const { isRelevant } = await import("../lib/google/plan");
  assert.equal(isRelevant("แปรง ขัด ห้องน้ำ ไฟฟ้า", "แปรงขัดไฟฟ้า"), true);
  assert.equal(isRelevant("ไร้ สาย", "แปรงขัดไฟฟ้า"), false);
  assert.equal(isRelevant("microtech mt 333d", "แปรงขัดไฟฟ้า"), false);
});
