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
  const plan = await planGoogleSearch(new GoogleAdsDemo(), "0", req, { currency: "THB", page: { title: "รองเท้าผ้าใบ", description: "", h1: "" } });
  assert.equal(plan.byAI, false);
  assert.equal(plan.adGroups.length, 1);
  const g = plan.adGroups[0];
  assert.ok(g.keywords.length >= 5 && g.keywords[0].searches === 2400);
  assert.ok(g.headlines.length >= 3 && g.headlines.every((h) => h.length <= 30));
  assert.ok(g.descriptions.length >= 2 && g.descriptions.every((d) => d.length <= 90));
  assert.ok(plan.warnings.some((w) => w.includes("คลิกต่อวัน"))); // งบ 20 เทียบราคาประมูลจริง
  assert.ok(plan.warnings.some((w) => w.includes("หน้าปลายทางไม่มีคำว่า"))); // หน้าเว็บไม่ตรงกับคำค้น
  assert.equal(plan.policy?.verdict, "pass");
  GPlanSchema.parse({ ...plan, policy: undefined, page: undefined });
  const input = toCampaignInput(req, plan, "PAUSED");
  assert.equal(input.bidding, "TARGET_SPEND");
  assert.equal(input.adGroups.length, 1);
  const ok = await planGoogleSearch(new GoogleAdsDemo(), "0", req, { currency: "THB", page: { title: "ไฟฉายจิ๋ว พกพา", description: "", h1: "" } });
  assert.ok(!ok.warnings.some((w) => w.includes("หน้าปลายทางไม่มีคำว่า")));
});

test("วัตถุประสงค์แปลงเป็นกลยุทธ์ประมูลของ Google และอ่านหัวเรื่องหน้าปลายทางได้", async () => {
  const { G_OBJECTIVES, parsePage, readLandingPage } = await import("../lib/google/plan");
  assert.deepEqual(Object.fromEntries(Object.entries(G_OBJECTIVES).map(([k, v]) => [k, v.bidding])), { sales: "MAXIMIZE_CONVERSIONS", leads: "MAXIMIZE_CONVERSIONS", traffic: "TARGET_SPEND", awareness: "TARGET_IMPRESSION_SHARE", manual: "MANUAL_CPC" });
  const pg = parsePage('<html><head><title>ไฟฉาย &amp; โคมไฟ</title><meta name="description" content="ร้านไฟฉาย"></head><body><h1>ไฟฉาย <b>จิ๋ว</b></h1></body></html>');
  assert.deepEqual(pg, { title: "ไฟฉาย & โคมไฟ", description: "ร้านไฟฉาย", h1: "ไฟฉาย จิ๋ว" });
  assert.equal(await readLandingPage("https://localhost/x"), null); // ไม่เรียกที่อยู่ภายใน
  assert.equal(await readLandingPage("https://10.0.0.1/x"), null);
});

test("ลิงก์ต้องเป็น https และข้อความต้องห้ามถูกบล็อก", () => {
  assert.equal(GPlanRequestSchema.safeParse({ product: "x1", finalUrl: "http://a.com", dailyBudget: 10 }).success, false);
  const grp = (headlines: string[], kw: string[] = []) => ({ adGroups: [{ name: "a", headlines, descriptions: [], keywords: kw.map((text) => ({ text, matchType: "PHRASE" as const })) }] });
  assert.equal(googlePolicy(grp(["สล็อตเว็บตรง"])).verdict, "block");
  assert.equal(googlePolicy(grp(["ไฟฉาย"], ["บาคาร่า"])).verdict, "block");
  assert.equal(googlePolicy({ ...grp(["ไฟฉาย"]), callouts: ["คาสิโนออนไลน์"] }).verdict, "block");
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
