/**
 * AI วางแผนแคมเปญ Google Search: เลือกคีย์เวิร์ดจากข้อมูลจริงของ Google Keyword Planner และเขียนข้อความโฆษณา (RSA)
 * โค้ดเป็นผู้บังคับข้อจำกัดของ Google เอง (ความยาว จำนวน คำซ้ำ) และตรวจกฎโฆษณาก่อนสร้างทุกครั้ง
 */
import { z } from "zod";
import { askJSON } from "@/lib/ai/claude";
import { checkPolicy, type PolicyResult } from "@/lib/policy/rules";
import { SHARE_DEFAULT_CEILING, type GoogleAdsClient, type KeywordIdea, type SearchCampaignInput } from "./client";

export const G_OBJECTIVES = {
  sales: { label: "ยอดขาย", desc: "Google หาคนที่มีแนวโน้มซื้อมากที่สุด ใช้ได้เมื่อเว็บติดตั้งการวัด Conversion (ยอดซื้อ) ของ Google แล้วเท่านั้น", bidding: "MAXIMIZE_CONVERSIONS", copy: "เน้นเหตุผลที่ควรซื้อตอนนี้ ราคา ข้อเสนอ การจัดส่ง การรับประกัน และคำชวนซื้อ" },
  leads: { label: "ลูกค้าเป้าหมาย (ลีด)", desc: "Google หาคนที่มีแนวโน้มกรอกฟอร์ม ทักแชท หรือโทรเข้ามา ใช้ได้เมื่อเว็บวัด Conversion ของ Google แล้วเท่านั้น", bidding: "MAXIMIZE_CONVERSIONS", copy: "เน้นสิ่งที่จะได้เมื่อติดต่อเข้ามา เช่น ปรึกษาฟรี ประเมินราคา และลดความกังวลก่อนติดต่อ" },
  traffic: { label: "การเข้าชมเว็บไซต์", desc: "Google ปรับราคาประมูลเองให้ได้คลิกมากที่สุดในงบ เหมาะกับลิงก์ Affiliate และเว็บที่ยังไม่ได้วัดยอดขาย", bidding: "TARGET_SPEND", copy: "เน้นสิ่งที่ผู้อ่านจะได้เห็นเมื่อคลิก เช่น ราคา รายละเอียด การเปรียบเทียบ" },
  awareness: { label: "การรับรู้ (ขึ้นหน้าแรกให้บ่อยที่สุด)", desc: "Google ประมูลให้โฆษณาขึ้นหน้าแรกของผลค้นหาบ่อยที่สุด เหมาะกับสร้างการจดจำชื่อร้านหรือแบรนด์ ต้นทุนต่อคลิกมักสูงกว่าแบบอื่น", bidding: "TARGET_IMPRESSION_SHARE", copy: "เน้นชื่อแบรนด์หรือร้าน และสิ่งที่ทำให้จำได้" },
  manual: { label: "คุมราคาต่อคลิกเอง", desc: "กำหนดราคาสูงสุดต่อคลิกเอง เหมาะกับงบน้อยที่อยากคุมต้นทุนแน่นอน", bidding: "MANUAL_CPC", copy: "เน้นสิ่งที่ผู้อ่านจะได้เห็นเมื่อคลิก" },
} as const;
export type GObjective = keyof typeof G_OBJECTIVES;
const OBJECTIVE_KEYS = Object.keys(G_OBJECTIVES) as [GObjective, ...GObjective[]];

export const HEADLINE_MAX = 30;
export const DESC_MAX = 90;
export const PATH_MAX = 15;
export const CALLOUT_MAX = 25;
export const MAX_AD_GROUPS = 3;

export const GPlanRequestSchema = z.object({
  product: z.string().min(2, "พิมพ์ชื่อสินค้าหรือบริการก่อน").max(200),
  details: z.string().max(1500).default(""),
  finalUrl: z.string().url("ใส่ลิงก์หน้าปลายทางที่ขึ้นต้นด้วย https://").refine((u) => u.startsWith("https://"), "ลิงก์ต้องขึ้นต้นด้วย https://"),
  objective: z.enum(OBJECTIVE_KEYS).default("traffic"),
  dailyBudget: z.number().positive().max(100000),
  maxCpc: z.number().positive().max(1000).optional(),
  locations: z.array(z.string().min(2).max(60)).max(10).default([]),
});
export type GPlanRequest = z.infer<typeof GPlanRequestSchema>;

const KeywordSchema = z.object({ text: z.string().min(1).max(80), matchType: z.enum(["EXACT", "PHRASE", "BROAD"]) });
const PlanKeyword = KeywordSchema.extend({ searches: z.number().optional(), bidHigh: z.number().nullable().optional() });
export const GAdGroupSchema = z.object({
  name: z.string().min(1).max(80),
  keywords: z.array(PlanKeyword).min(1).max(20),
  headlines: z.array(z.string().min(1).max(HEADLINE_MAX)).min(3).max(15),
  descriptions: z.array(z.string().min(1).max(DESC_MAX)).min(2).max(4),
});
export type GAdGroup = z.infer<typeof GAdGroupSchema>;
export const GPlanSchema = z.object({
  campaignName: z.string().min(1).max(120),
  why: z.string(),
  /** หนึ่งกลุ่มต่อหนึ่งเจตนาค้นหา: คีย์เวิร์ดกับข้อความของกลุ่มเดียวกันต้องพูดเรื่องเดียวกัน */
  adGroups: z.array(GAdGroupSchema).min(1).max(MAX_AD_GROUPS),
  negatives: z.array(z.string().min(1).max(60)).max(25),
  callouts: z.array(z.string().min(1).max(CALLOUT_MAX)).max(8).default([]),
  path1: z.string().max(PATH_MAX).default(""),
  path2: z.string().max(PATH_MAX).default(""),
  expectation: z.string(),
  warnings: z.array(z.string()),
  byAI: z.boolean(),
});
export type GPlan = z.infer<typeof GPlanSchema> & { policy?: PolicyResult; page?: PageInfo | null };

export interface PageInfo { title: string; description: string; h1: string }

const AiSchema = z.object({
  campaign_name: z.string().max(80),
  why: z.string().describe("เหตุผลของการแบ่งกลุ่มและมุมข้อความ 1-3 ประโยค ภาษาไทยง่าย ๆ"),
  ad_groups: z.array(z.object({
    theme: z.string().max(60).describe("ชื่อกลุ่มตามเจตนาค้นหา เช่น ราคา, ยี่ห้อ, ใช้ทำอะไร"),
    keywords: z.array(KeywordSchema).max(12).describe("คีย์เวิร์ดของเจตนานี้เท่านั้น เลือกจากรายการที่ให้เป็นหลัก"),
    headlines: z.array(z.string()).max(15).describe(`พาดหัว 10-15 แบบของกลุ่มนี้ แต่ละแบบไม่เกิน ${HEADLINE_MAX} ตัวอักษร นับทุกตัวรวมสระ วรรณยุกต์ และเว้นวรรค`),
    descriptions: z.array(z.string()).max(4).describe(`คำอธิบาย 4 แบบ แต่ละแบบไม่เกิน ${DESC_MAX} ตัวอักษร`),
  })).max(MAX_AD_GROUPS).describe("1-3 กลุ่ม งบน้อยหรือคำค้นน้อยให้ใช้กลุ่มเดียว"),
  negatives: z.array(z.string()).max(20).describe("คำที่ไม่ต้องการให้โฆษณาขึ้น เช่น ฟรี มือสอง วิธีทำ"),
  callouts: z.array(z.string()).max(6).describe(`ข้อความเสริมสั้น ๆ ใต้โฆษณา 4-6 แบบ ไม่เกิน ${CALLOUT_MAX} ตัวอักษร ใช้เฉพาะข้อเท็จจริงที่ผู้ใช้ให้มา ไม่ซ้ำกับพาดหัว ถ้าไม่มีข้อมูลพอให้เว้นว่าง`),
  path1: z.string().describe(`คำสั้นต่อท้ายลิงก์ที่แสดง ไม่เกิน ${PATH_MAX} ตัวอักษร ไม่มีเว้นวรรค ควรเป็นคีย์เวิร์ดหลัก`),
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

/** อ่านหัวเรื่องของหน้าปลายทาง เพื่อให้ข้อความโฆษณาตรงกับหน้า (ความเกี่ยวข้องของหน้าปลายทางเป็นส่วนหนึ่งของคะแนนคุณภาพ) */
export async function readLandingPage(url: string): Promise<PageInfo | null> {
  try {
    const u = new URL(url);
    // ไม่ให้เซิร์ฟเวอร์ไปเรียกที่อยู่ภายใน
    if (u.protocol !== "https:" || /^(localhost|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(u.hostname) || !u.hostname.includes(".") || /\.(internal|local)$/i.test(u.hostname)) return null;
    const res = await fetch(u, { signal: AbortSignal.timeout(5000), redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; AdsLandingCheck/1.0)", accept: "text/html" } });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("html")) return null;
    return parsePage((await res.text()).slice(0, 300_000));
  } catch {
    return null;
  }
}

export function parsePage(html: string): PageInfo {
  const txt = (m: RegExpMatchArray | null) => (m?.[1] || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  return {
    title: txt(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)),
    description: txt(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)),
    h1: txt(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)),
  };
}

export async function planGoogleSearch(client: GoogleAdsClient, customerId: string, req: GPlanRequest, ctx: { currency: string; useAI?: boolean; page?: PageInfo | null }): Promise<GPlan> {
  const warnings: string[] = [];
  const obj = G_OBJECTIVES[req.objective];
  // ใช้ชื่อสินค้าเป็นคำตั้งต้นเท่านั้น: จุดขายอย่าง "ไร้สาย" หรือ "ส่งฟรี" ทำให้ Google เสนอคำที่ไม่เกี่ยวกับสินค้า
  const seeds = [req.product.trim()];
  const [ideasRes, page] = await Promise.all([
    client.keywordIdeas(customerId, seeds).then((r) => r.sort((a, b) => b.searches - a.searches), (e: Error) => { warnings.push(`ดึงข้อมูลคำค้นจาก Google ไม่ได้ จึงใช้คำจากชื่อสินค้าแทน (${e.message.slice(0, 100)})`); return [] as KeywordIdea[]; }),
    ctx.page !== undefined ? Promise.resolve(ctx.page) : readLandingPage(req.finalUrl),
  ]);
  const ideas = ideasRes;
  const ideaBy = new Map(ideas.map((i) => [i.text.replace(/\s+/g, "").toLowerCase(), i]));
  const lookup = (t: string) => ideaBy.get(t.replace(/\s+/g, "").toLowerCase());

  // หน้าปลายทางต้องพูดถึงสินค้าเดียวกับคำค้น ไม่อย่างนั้นคะแนนคุณภาพต่ำและจ่ายแพงขึ้น
  if (page) {
    const pageText = `${page.title} ${page.description} ${page.h1}`.replace(/\s+/g, "").toLowerCase();
    const tokens = req.product.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
    const whole = req.product.replace(/\s+/g, "").toLowerCase();
    if (pageText && !pageText.includes(whole) && !tokens.some((t) => pageText.includes(t))) warnings.push(`หน้าปลายทางไม่มีคำว่า "${req.product}" ในหัวเรื่องหรือคำอธิบายของหน้า Google จะให้คะแนนความเกี่ยวข้องต่ำและคิดค่าคลิกแพงขึ้น ควรใส่ชื่อสินค้าในหัวเรื่องของหน้า`);
  } else {
    warnings.push("อ่านหน้าปลายทางไม่ได้ จึงยังไม่ได้ตรวจว่าเนื้อหาหน้าเว็บตรงกับคำค้นหรือไม่");
  }

  let ai: z.infer<typeof AiSchema> | null = null;
  if (ctx.useAI !== false && process.env.ANTHROPIC_API_KEY) {
    try {
      ai = await askJSON({
        schema: AiSchema,
        effort: "low",
        maxTokens: 7000,
        system: GOOGLE_SYSTEM,
        user: `วางแผนแคมเปญ Google Search หนึ่งแคมเปญสำหรับตลาดไทย

สินค้า/บริการ: ${req.product}
รายละเอียดและจุดขาย: ${req.details || "(ไม่ได้ระบุ)"}
หน้าปลายทาง: ${req.finalUrl}
หัวเรื่องของหน้าปลายทาง: ${page ? `${page.title} | ${page.h1} | ${page.description}` : "(อ่านไม่ได้)"}
จุดประสงค์: ${obj.label} – มุมข้อความ: ${obj.copy}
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
  const seen = new Set<string>();
  const fitKeywords = (list: Array<{ text: string; matchType: "EXACT" | "PHRASE" | "BROAD" }>) => list
    .map((k) => ({ text: cleanKeyword(k.text), matchType: k.matchType }))
    .filter((k) => k.text && !seen.has(`${k.matchType}|${k.text.toLowerCase()}`) && seen.add(`${k.matchType}|${k.text.toLowerCase()}`))
    .slice(0, 12)
    .map((k) => ({ ...k, searches: lookup(k.text)?.searches, bidHigh: lookup(k.text)?.bidHigh ?? null }));

  const rawGroups = ai?.ad_groups.length
    ? ai.ad_groups.map((g) => ({ name: g.theme, keywords: g.keywords, headlines: g.headlines, descriptions: g.descriptions }))
    : [{ name: req.product, keywords: ideas.filter((i) => isRelevant(i.text, req.product)).slice(0, 10).map((i) => ({ text: i.text, matchType: "PHRASE" as const })), headlines: [], descriptions: [] }];
  let dropped = 0;
  const adGroups: GAdGroup[] = [];
  for (const g of rawGroups.slice(0, MAX_AD_GROUPS)) {
    const keywords = fitKeywords(g.keywords);
    if (!keywords.length) continue; // กลุ่มที่ไม่มีคีย์เวิร์ดเหลือ ไม่มีประโยชน์
    const fitted = fitTexts(g.headlines, HEADLINE_MAX, 15, true);
    dropped += g.headlines.length - fitted.length;
    const headlines = fitTexts([...fitted, ...(fitted.length < 6 ? fb.headlines : []), "ดูราคาล่าสุด", "สั่งซื้อออนไลน์", "ดูรายละเอียดเพิ่มเติม"], HEADLINE_MAX, fitted.length >= 3 ? Math.max(fitted.length, 6) : 6, true);
    const descriptions = fitTexts([...g.descriptions, ...fb.descriptions], DESC_MAX, Math.max(2, Math.min(4, g.descriptions.length || 2)), false);
    adGroups.push({ name: cleanAdText(g.name, false).slice(0, 60) || req.product, keywords, headlines, descriptions });
  }
  if (!adGroups.length) {
    adGroups.push({ name: req.product, keywords: fitKeywords([{ text: req.product, matchType: "PHRASE" }]), headlines: fitTexts(fb.headlines, HEADLINE_MAX, 6, true), descriptions: fitTexts(fb.descriptions, DESC_MAX, 2, false) });
  }
  if (dropped > 2) warnings.push(`พาดหัว ${dropped} แบบยาวเกิน 30 ตัวอักษรหรือซ้ำกันจึงถูกตัดออก เพิ่มเองได้ก่อนสร้าง`);
  const negatives = [...new Set((ai?.negatives ?? ["ฟรี", "มือสอง", "วิธีทำ", "pdf"]).map(cleanKeyword).filter(Boolean))].slice(0, 20);
  const callouts = fitTexts(ai?.callouts ?? [], CALLOUT_MAX, 6, true);

  // งบเทียบกับราคาประมูลจริง: ถ้าได้ไม่ถึงราว 10 คลิกต่อวัน ระบบของ Google จะเรียนรู้ช้า
  const bids = adGroups.flatMap((g) => g.keywords.map((k) => k.bidHigh)).filter((b): b is number => typeof b === "number" && b > 0);
  const avgBid = bids.length ? bids.reduce((s, b) => s + b, 0) / bids.length : 0;
  if (avgBid && req.dailyBudget / avgBid < 10) warnings.push(`งบ ${req.dailyBudget} ต่อวัน ได้ประมาณ ${Math.max(1, Math.floor(req.dailyBudget / avgBid))} คลิกต่อวัน (ราคาประมูลหน้าแรกเฉลี่ย ${avgBid.toFixed(1)}) ข้อมูลจะสะสมช้า`);
  if (adGroups.length > 1 && avgBid && req.dailyBudget / avgBid < 10 * adGroups.length) warnings.push(`งบนี้แบ่ง ${adGroups.length} กลุ่มแล้วแต่ละกลุ่มได้คลิกน้อย ลบกลุ่มที่สำคัญน้อยกว่าออกได้`);
  if (obj.bidding === "MAXIMIZE_CONVERSIONS") warnings.push("จุดประสงค์นี้ใช้ได้ดีเมื่อหน้าปลายทางติดตั้งการวัด Conversion ของ Google แล้ว ถ้ายังไม่ได้ติด ให้เลือก \"การเข้าชมเว็บไซต์\" แทน");
  if (req.objective === "awareness") warnings.push(`แบบการรับรู้ตั้งเป้าให้ขึ้นหน้าแรกราว 90% ของการค้นหา โดยจ่ายไม่เกิน ${req.maxCpc || SHARE_DEFAULT_CEILING} ต่อคลิก ถ้าเพดานต่ำกว่าราคาประมูลจริง โฆษณาจะขึ้นน้อย`);
  if (req.objective === "manual" && !req.maxCpc) warnings.push("ยังไม่ได้ใส่ราคาสูงสุดต่อคลิก Google จะใช้ค่าเริ่มต้นของบัญชี");

  const plan: GPlan = {
    campaignName: (ai?.campaign_name || `Search - ${req.product}`).slice(0, 80),
    why: ai?.why ?? "เลือกคำที่มีคนค้นมากที่สุดจากข้อมูลของ Google และใช้ข้อความพื้นฐาน (ยังไม่ได้ใช้ AI เพราะไม่ได้ตั้งค่า key หรือ AI ตอบไม่ทัน)",
    adGroups, negatives, callouts,
    path1: cleanKeyword(ai?.path1 ?? "").replace(/\s/g, "").slice(0, PATH_MAX),
    path2: cleanKeyword(ai?.path2 ?? "").replace(/\s/g, "").slice(0, PATH_MAX),
    expectation: ai?.expectation ?? "ช่วง 1-2 สัปดาห์แรก Google ยังเรียนรู้ ตัวเลขจะแกว่ง ควรดูคำค้นจริงที่คนพิมพ์แล้วกันคำที่ไม่เกี่ยวออก",
    warnings: [...warnings, ...(ai?.warnings ?? [])],
    byAI: !!ai,
    page,
  };
  plan.policy = googlePolicy(plan);
  return plan;
}

export const planTexts = (plan: Pick<GPlan, "adGroups"> & { callouts?: string[] }) =>
  [...plan.adGroups.flatMap((g) => [...g.headlines, ...g.descriptions, ...g.keywords.map((k) => k.text)]), ...(plan.callouts ?? [])];

/** ตรวจกฎโฆษณากับข้อความและคีย์เวิร์ดทั้งหมดของแผน */
export function googlePolicy(plan: Pick<GPlan, "adGroups"> & { callouts?: string[] }): PolicyResult {
  return checkPolicy(planTexts(plan).join("\n"));
}

export function toCampaignInput(req: GPlanRequest, plan: GPlan, status: "ENABLED" | "PAUSED"): SearchCampaignInput {
  return {
    name: plan.campaignName, dailyBudget: req.dailyBudget, bidding: G_OBJECTIVES[req.objective].bidding, maxCpc: req.maxCpc, locations: req.locations,
    adGroups: plan.adGroups.map((g) => ({ name: g.name, keywords: g.keywords.map((k) => ({ text: k.text, matchType: k.matchType })), headlines: g.headlines, descriptions: g.descriptions })),
    negatives: plan.negatives, callouts: plan.callouts, finalUrl: req.finalUrl, path1: plan.path1 || undefined, path2: plan.path2 || undefined, status,
  };
}

const GOOGLE_SYSTEM = `คุณคือผู้เชี่ยวชาญ Google Ads Search ระดับ senior ที่ดูแลบัญชีในประเทศไทย เขียนภาษาไทยที่คนไทยใช้ค้นและอ่านจริง

หลักคะแนนคุณภาพ (Quality Score) ซึ่งกำหนดอันดับและราคาต่อคลิก มี 3 ส่วนที่ต้องตรงกัน คือ คำค้น ข้อความโฆษณา และหน้าปลายทาง:
- แบ่งกลุ่มโฆษณาตามเจตนาค้นหา กลุ่มหนึ่งมีเจตนาเดียว เช่น กลุ่มราคา กลุ่มยี่ห้อ/รุ่น กลุ่มการใช้งาน อย่ารวมคำต่างเจตนาไว้กลุ่มเดียว
- พาดหัวอย่างน้อย 3 แบบของแต่ละกลุ่มต้องมีคีย์เวิร์ดหลักของกลุ่มนั้นแบบเดียวกับที่คนพิมพ์ค้น
- ข้อความต้องสอดคล้องกับหัวเรื่องของหน้าปลายทางที่ให้มา อย่าสัญญาสิ่งที่หน้าเว็บไม่มี ถ้าหน้าปลายทางไม่ตรงกับคำค้น ให้เตือนใน warnings
- งบที่ได้ไม่ถึงราว 20 คลิกต่อวัน หรือมีคำค้นที่เกี่ยวข้องน้อยกว่า 8 คำ ให้ใช้กลุ่มเดียว การแบ่งกลุ่มมากเกินงบทำให้ทุกกลุ่มข้อมูลไม่พอ
- callouts ช่วยเพิ่มพื้นที่โฆษณาและอันดับ ใช้เฉพาะข้อเท็จจริงที่ผู้ใช้ให้มา เช่น ส่งฟรี เก็บเงินปลายทาง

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
