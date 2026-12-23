/**
 * AI วางแผนแคมเปญ Google Search: เลือกคีย์เวิร์ดจากข้อมูลจริงของ Google Keyword Planner และเขียนข้อความโฆษณา (RSA)
 * โค้ดเป็นผู้บังคับข้อจำกัดของ Google เอง (ความยาว จำนวน คำซ้ำ) และตรวจกฎโฆษณาก่อนสร้างทุกครั้ง
 */
import { z } from "zod";
import { askJSON } from "@/lib/ai/claude";
import { checkPolicy, type PolicyResult } from "@/lib/policy/rules";
import type { GoogleAdsClient, KeywordIdea, SearchCampaignInput } from "./client";

export const G_OBJECTIVES = {
  traffic: { label: "ให้คนคลิกเข้าเว็บมากที่สุด", desc: "Google ปรับราคาประมูลเองเพื่อให้ได้คลิกมากที่สุดในงบ เหมาะกับลิงก์ Affiliate และเว็บที่ยังไม่ได้วัดยอดขาย", bidding: "TARGET_SPEND" },
  conversions: { label: "ให้ได้ยอดขายหรือลูกค้ามากที่สุด", desc: "Google หาคนที่มีแนวโน้มซื้อหรือกรอกฟอร์ม ใช้ได้เมื่อเว็บติดตั้งการวัด Conversion ของ Google แล้วเท่านั้น", bidding: "MAXIMIZE_CONVERSIONS" },
  manual: { label: "คุมราคาต่อคลิกเอง", desc: "กำหนดราคาสูงสุดต่อคลิกเอง เหมาะกับงบน้อยที่อยากคุมต้นทุนแน่นอน", bidding: "MANUAL_CPC" },
} as const;
export type GObjective = keyof typeof G_OBJECTIVES;

export const HEADLINE_MAX = 30;
export const DESC_MAX = 90;
export const PATH_MAX = 15;

export const GPlanRequestSchema = z.object({
  product: z.string().min(2, "พิมพ์ชื่อสินค้าหรือบริการก่อน").max(200),
  details: z.string().max(1500).default(""),
  finalUrl: z.string().url("ใส่ลิงก์หน้าปลายทางที่ขึ้นต้นด้วย https://").refine((u) => u.startsWith("https://"), "ลิงก์ต้องขึ้นต้นด้วย https://"),
  objective: z.enum(["traffic", "conversions", "manual"]).default("traffic"),
  dailyBudget: z.number().positive().max(100000),
  maxCpc: z.number().positive().max(1000).optional(),
  locations: z.array(z.string().min(2).max(60)).max(10).default([]),
});
export type GPlanRequest = z.infer<typeof GPlanRequestSchema>;

const KeywordSchema = z.object({ text: z.string().min(1).max(80), matchType: z.enum(["EXACT", "PHRASE", "BROAD"]) });
export const GPlanSchema = z.object({
  campaignName: z.string().min(1).max(120),
  why: z.string(),
  keywords: z.array(KeywordSchema.extend({ searches: z.number().optional(), bidHigh: z.number().nullable().optional() })).min(1).max(25),
  negatives: z.array(z.string().min(1).max(60)).max(25),
  headlines: z.array(z.string().min(1).max(HEADLINE_MAX)).min(3).max(15),
  descriptions: z.array(z.string().min(1).max(DESC_MAX)).min(2).max(4),
  path1: z.string().max(PATH_MAX).default(""),
  path2: z.string().max(PATH_MAX).default(""),
  expectation: z.string(),
  warnings: z.array(z.string()),
  byAI: z.boolean(),
});
export type GPlan = z.infer<typeof GPlanSchema> & { policy?: PolicyResult };

const AiSchema = z.object({
  campaign_name: z.string().max(80),
  why: z.string().describe("เหตุผลของโครงคีย์เวิร์ดและมุมข้อความ 1-3 ประโยค ภาษาไทยง่าย ๆ"),
  keywords: z.array(KeywordSchema).max(20).describe("คีย์เวิร์ดที่คนค้นเมื่อพร้อมซื้อ เลือกจากรายการที่ให้เป็นหลัก"),
  negatives: z.array(z.string()).max(20).describe("คำที่ไม่ต้องการให้โฆษณาขึ้น เช่น ฟรี มือสอง วิธีทำ"),
  headlines: z.array(z.string()).max(15).describe(`พาดหัว 12-15 แบบ แต่ละแบบไม่เกิน ${HEADLINE_MAX} ตัวอักษร นับทุกตัวรวมสระ วรรณยุกต์ และเว้นวรรค`),
  descriptions: z.array(z.string()).max(4).describe(`คำอธิบาย 4 แบบ แต่ละแบบไม่เกิน ${DESC_MAX} ตัวอักษร`),
  path1: z.string().describe(`คำสั้นต่อท้ายลิงก์ที่แสดง ไม่เกิน ${PATH_MAX} ตัวอักษร ไม่มีเว้นวรรค`),
  path2: z.string(),
  expectation: z.string().describe("สิ่งที่ควรคาดหวังจากงบนี้ อิงราคาประมูลและปริมาณค้นหาที่ให้ ไม่การันตีตัวเลข"),
  warnings: z.array(z.string()).max(4),
});

/** นับความยาวแบบเดียวกับที่ Pipeboard ตรวจ (ทุกตัวอักษรรวมสระและวรรณยุกต์) */
export const glen = (s: string) => s.length;

/** ทำความสะอาดข้อความโฆษณาให้ผ่านกฎรูปแบบของ Google: ไม่มีอีโมจิ ไม่มีเครื่องหมายซ้ำ ไม่มี ! ในพาดหัว */
export function cleanAdText(s: string, headline: boolean): string {
  let t = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").replace(/([!?.,])\1+/g, "$1").trim();
  if (headline) t = t.replace(/!/g, "").trim();
  return t;
}

/** คัดข้อความให้เหลือเฉพาะที่ไม่เกินความยาวและไม่ซ้ำกัน */
export function fitTexts(list: string[], max: number, limit: number, headline: boolean): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const t = cleanAdText(raw, headline);
    if (!t || glen(t) > max || out.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

/** คำค้นเกี่ยวกับสินค้าหรือไม่: อย่างน้อยครึ่งหนึ่งของคำย่อย (ที่ Google ตัดคำให้แล้ว) ต้องอยู่ในชื่อสินค้า */
export function isRelevant(idea: string, product: string): boolean {
  const p = product.replace(/\s+/g, "").toLowerCase();
  const tokens = idea.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  if (!tokens.length) return false;
  const hit = tokens.filter((t) => p.includes(t)).length;
  return hit >= 1 && hit >= tokens.length / 2;
}

export function cleanKeyword(s: string): string {
  // Google ไม่รับสัญลักษณ์พิเศษในคีย์เวิร์ด
  return s.replace(/[!@%^*()={};~`<>?\\|,"\[\]+]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

function fallbackCopy(req: GPlanRequest) {
  const p = req.product.trim();
  const short = glen(p) <= 20 ? p : p.slice(0, 20).trim();
  return {
    headlines: [short, `${short} ราคาล่าสุด`, `สั่งซื้อ ${short}`, "ดูราคาและรายละเอียด", "เช็กโปรล่าสุดได้ที่นี่", "สั่งซื้อออนไลน์ได้เลย"],
    descriptions: [`${short} ดูรายละเอียด ราคา และโปรโมชันล่าสุดก่อนตัดสินใจ`, "ดูข้อมูลสินค้า ราคา และวิธีสั่งซื้อได้ในหน้าเดียว กดดูรายละเอียดได้เลย"],
  };
}

export async function planGoogleSearch(client: GoogleAdsClient, customerId: string, req: GPlanRequest, ctx: { currency: string; useAI?: boolean }): Promise<GPlan> {
  const warnings: string[] = [];
  // ใช้ชื่อสินค้าเป็นคำตั้งต้นเท่านั้น: จุดขายอย่าง "ไร้สาย" หรือ "ส่งฟรี" ทำให้ Google เสนอคำที่ไม่เกี่ยวกับสินค้า
  const seeds = [req.product.trim()];
  let ideas: KeywordIdea[] = [];
  try {
    ideas = (await client.keywordIdeas(customerId, seeds)).sort((a, b) => b.searches - a.searches);
  } catch (e) {
    warnings.push(`ดึงข้อมูลคำค้นจาก Google ไม่ได้ จึงใช้คำจากชื่อสินค้าแทน (${(e as Error).message.slice(0, 100)})`);
  }
  const ideaBy = new Map(ideas.map((i) => [i.text.replace(/\s+/g, "").toLowerCase(), i]));
  const lookup = (t: string) => ideaBy.get(t.replace(/\s+/g, "").toLowerCase());

  let ai: z.infer<typeof AiSchema> | null = null;
  if (ctx.useAI !== false && process.env.ANTHROPIC_API_KEY) {
    try {
      ai = await askJSON({
        schema: AiSchema,
        effort: "low",
        maxTokens: 5000,
        system: GOOGLE_SYSTEM,
        user: `วางแผนแคมเปญ Google Search หนึ่งแคมเปญ หนึ่งกลุ่มโฆษณา สำหรับตลาดไทย

สินค้า/บริการ: ${req.product}
รายละเอียดและจุดขาย: ${req.details || "(ไม่ได้ระบุ)"}
หน้าปลายทาง: ${req.finalUrl}
จุดประสงค์: ${G_OBJECTIVES[req.objective].label}
งบ: ${req.dailyBudget} ${ctx.currency} ต่อวัน${req.maxCpc ? ` ราคาสูงสุดต่อคลิก ${req.maxCpc}` : ""}
พื้นที่: ${req.locations.length ? req.locations.join(", ") : "ทั้งประเทศไทย"}

คำค้นจริงจาก Google Keyword Planner (คำ | ค้นต่อเดือน | การแข่งขัน | ราคาประมูลหน้าแรก ต่ำ-สูง):
${ideas.slice(0, 40).map((i) => `${i.text} | ${i.searches} | ${i.competition} | ${i.bidLow ?? "-"}-${i.bidHigh ?? "-"}`).join("\n") || "(ไม่มีข้อมูล ให้เสนอจากความรู้)"}`,
      });
    } catch (e) {
      warnings.push(`AI ตอบไม่สำเร็จ ใช้แผนพื้นฐานแทน (${(e as Error).message.slice(0, 80)})`);
    }
  }

  const fb = fallbackCopy(req);
  let headlines = fitTexts([...(ai?.headlines ?? []), ...fb.headlines], HEADLINE_MAX, 15, true);
  let descriptions = fitTexts([...(ai?.descriptions ?? []), ...fb.descriptions], DESC_MAX, 4, false);
  if (ai && headlines.length < Math.min(ai.headlines.length, 8)) warnings.push("พาดหัวบางแบบยาวเกิน 30 ตัวอักษรจึงถูกตัดออก แก้เพิ่มเองได้ก่อนสร้าง");
  if (headlines.length < 3) headlines = fitTexts([...headlines, "ดูราคาล่าสุด", "สั่งซื้อออนไลน์", "ดูรายละเอียดเพิ่มเติม"], HEADLINE_MAX, 15, true);
  if (descriptions.length < 2) descriptions = fitTexts([...descriptions, "ดูรายละเอียด ราคา และโปรโมชันล่าสุดได้ที่นี่", "กดเข้าไปดูข้อมูลสินค้าและเปรียบเทียบก่อนตัดสินใจซื้อ"], DESC_MAX, 4, false);

  const picked = ai?.keywords.length ? ai.keywords : ideas.filter((i) => isRelevant(i.text, req.product)).slice(0, 10).map((i) => ({ text: i.text, matchType: "PHRASE" as const }));
  const seen = new Set<string>();
  const keywords = (picked.length ? picked : [{ text: req.product, matchType: "PHRASE" as const }])
    .map((k) => ({ text: cleanKeyword(k.text), matchType: k.matchType }))
    .filter((k) => k.text && !seen.has(`${k.matchType}|${k.text.toLowerCase()}`) && seen.add(`${k.matchType}|${k.text.toLowerCase()}`))
    .slice(0, 20)
    .map((k) => ({ ...k, searches: lookup(k.text)?.searches, bidHigh: lookup(k.text)?.bidHigh ?? null }));
  const negatives = [...new Set((ai?.negatives ?? ["ฟรี", "มือสอง", "วิธีทำ", "pdf"]).map(cleanKeyword).filter(Boolean))].slice(0, 20);

  // งบเทียบกับราคาประมูลจริง: ถ้าได้ไม่ถึงราว 10 คลิกต่อวัน ระบบของ Google จะเรียนรู้ช้า
  const bids = keywords.map((k) => k.bidHigh).filter((b): b is number => typeof b === "number" && b > 0);
  const avgBid = bids.length ? bids.reduce((s, b) => s + b, 0) / bids.length : 0;
  if (avgBid && req.dailyBudget / avgBid < 10) warnings.push(`งบ ${req.dailyBudget} ต่อวัน ได้ประมาณ ${Math.max(1, Math.floor(req.dailyBudget / avgBid))} คลิกต่อวัน (ราคาประมูลหน้าแรกเฉลี่ย ${avgBid.toFixed(1)}) ข้อมูลจะสะสมช้า`);
  if (req.objective === "conversions") warnings.push("จุดประสงค์นี้ใช้ได้ดีเมื่อหน้าปลายทางติดตั้งการวัด Conversion ของ Google แล้ว ถ้ายังไม่ได้ติด ให้เลือกแบบคลิกเข้าเว็บ");
  if (req.objective === "manual" && !req.maxCpc) warnings.push("ยังไม่ได้ใส่ราคาสูงสุดต่อคลิก Google จะใช้ค่าเริ่มต้นของบัญชี");

  const plan: GPlan = {
    campaignName: (ai?.campaign_name || `Search - ${req.product}`).slice(0, 80),
    why: ai?.why ?? "เลือกคำที่มีคนค้นมากที่สุดจากข้อมูลของ Google และใช้ข้อความพื้นฐาน (ยังไม่ได้ใช้ AI เพราะไม่ได้ตั้งค่า key หรือ AI ตอบไม่ทัน)",
    keywords, negatives, headlines, descriptions,
    path1: cleanKeyword(ai?.path1 ?? "").replace(/\s/g, "").slice(0, PATH_MAX),
    path2: cleanKeyword(ai?.path2 ?? "").replace(/\s/g, "").slice(0, PATH_MAX),
    expectation: ai?.expectation ?? "ช่วง 1-2 สัปดาห์แรก Google ยังเรียนรู้ ตัวเลขจะแกว่ง ควรดูคำค้นจริงที่คนพิมพ์แล้วกันคำที่ไม่เกี่ยวออก",
    warnings: [...warnings, ...(ai?.warnings ?? [])],
    byAI: !!ai,
  };
  plan.policy = googlePolicy(plan);
  return plan;
}

/** ตรวจกฎโฆษณากับข้อความและคีย์เวิร์ดทั้งหมดของแผน */
export function googlePolicy(plan: Pick<GPlan, "headlines" | "descriptions" | "keywords">): PolicyResult {
  return checkPolicy([...plan.headlines, ...plan.descriptions, ...plan.keywords.map((k) => k.text)].join("\n"));
}

export function toCampaignInput(req: GPlanRequest, plan: GPlan, status: "ENABLED" | "PAUSED"): SearchCampaignInput {
  return {
    name: plan.campaignName, dailyBudget: req.dailyBudget, bidding: G_OBJECTIVES[req.objective].bidding, maxCpc: req.maxCpc, locations: req.locations,
    keywords: plan.keywords.map((k) => ({ text: k.text, matchType: k.matchType })), negatives: plan.negatives,
    headlines: plan.headlines, descriptions: plan.descriptions, finalUrl: req.finalUrl, path1: plan.path1 || undefined, path2: plan.path2 || undefined, status,
  };
}

const GOOGLE_SYSTEM = `คุณคือผู้เชี่ยวชาญ Google Ads Search ระดับ senior ที่ดูแลบัญชีในประเทศไทย เขียนภาษาไทยที่คนไทยใช้ค้นและอ่านจริง

หลักการเลือกคีย์เวิร์ด:
- เลือกคำที่แสดงเจตนาซื้อ (ราคา ซื้อ ยี่ห้อ รุ่น ร้าน ใกล้ฉัน) ก่อนคำหาความรู้ทั่วไป
- งบน้อยกว่า 300 บาทต่อวัน ให้ใช้ 5-10 คำ แบบ PHRASE และ EXACT เป็นหลัก หลีกเลี่ยง BROAD เพราะเปลืองงบกับคำไม่เกี่ยว
- ใช้ BROAD เฉพาะเมื่อจุดประสงค์คือยอดขายที่วัด Conversion ได้และงบพอ
- ทุกคำต้องตรงกับสิ่งที่หน้าปลายทางขายจริง อย่าใส่ชื่อแบรนด์คู่แข่ง
- คำกันออก (negatives) ให้กันคนที่ไม่ซื้อ เช่น ฟรี มือสอง วิธีทำ ซ่อม สมัครงาน ตามความเหมาะสมของสินค้า

หลักการเขียนโฆษณา Responsive Search Ad:
- พาดหัวแต่ละแบบต้องอ่านรู้เรื่องเมื่ออยู่ลำพัง และเมื่อ Google สลับมาต่อกันแบบใดก็ได้ ห้ามเขียนประโยคที่ต้องอ่านต่อเนื่องข้ามพาดหัว
- กระจายมุม: 3-4 แบบใส่คีย์เวิร์ดหลักตรง ๆ, 3-4 แบบบอกประโยชน์หรือจุดต่าง, 2-3 แบบบอกข้อเสนอหรือราคาเฉพาะที่ผู้ใช้ให้ข้อมูลมา, 2-3 แบบเป็นคำชวนให้ทำ, 1-2 แบบสร้างความน่าเชื่อถือ
- พาดหัวต้องต่างกันจริง ไม่ใช่สลับคำ เพราะ Google ให้คะแนนความหลากหลาย
- ภาษาไทยนับทุกตัวอักษรรวมสระบน สระล่าง วรรณยุกต์ และเว้นวรรค พาดหัวไม่เกิน 30 คำอธิบายไม่เกิน 90 ให้นับก่อนตอบ ถ้าใกล้เกินให้เขียนสั้นลง
- ห้ามใช้อีโมจิ เครื่องหมายซ้ำ เครื่องหมายตกใจในพาดหัว ตัวพิมพ์ใหญ่ทั้งคำ เบอร์โทร หรือคำว่า "คลิกที่นี่"
- ห้ามแต่งราคา ส่วนลด รีวิว รางวัล หรือการรับรองที่ผู้ใช้ไม่ได้ให้ข้อมูลมา
- ห้ามอ้างดีที่สุด อันดับหนึ่ง การันตีผล รักษาโรค หรือระบุลักษณะส่วนตัวของผู้อ่าน
- เป้าหมายคือโฆษณาที่ถูกกฎจริง ห้ามสะกดเลี่ยงคำหรือเขียนให้หลบระบบตรวจ ถ้าสินค้าลงโฆษณาไม่ได้ ให้บอกใน warnings และไม่ต้องเขียนข้อความ
- อย่าการันตีตัวเลขผลลัพธ์`;
