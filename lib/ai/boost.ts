/**
 * ยิงแอดจากโพสต์เดิมของเพจ: ผู้ใช้เลือกโพสต์ + งบ + พิมพ์เป้าหมายเป็นภาษาคน
 * AI เลือก "วิธียิง" จาก 5 แบบที่ใช้กับโพสต์เดิมได้จริง และเสนอกลุ่มเป้าหมาย
 * โค้ดเป็นผู้แปลงวิธียิงเป็นค่าของ Meta เอง (AI ไม่ได้กำหนด objective ดิบ) เพื่อกันชุดค่าที่ Meta ไม่รับ
 */
import { z } from "zod";
import { askJSON } from "./claude";
import type { MetaClient } from "@/lib/meta/client";
import { minTargetAge, type PagePost, type TargetingSpec } from "@/lib/meta/types";
import { checkPolicy, type PolicyResult } from "@/lib/policy/rules";

type Strategy = {
  label: string;
  /** คำอธิบายสั้น ๆ ว่า Meta จะหาคนแบบไหนให้ */
  desc: string;
  group: "การรับรู้" | "การมีส่วนร่วม" | "เข้าเว็บไซต์";
  objective: string;
  goal: string;
  destination?: string;
  cta?: string;
  needsPagePromo: boolean;
  /** สิ่งที่ต้องมีก่อนจึงเลือกได้ */
  needs?: "link" | "video" | "pixel";
  /** เหตุการณ์ของพิกเซลที่ใช้วัดผล (เฉพาะแบบที่ต้องมีพิกเซล) */
  pixelEvent?: string;
};

export const STRATEGIES = {
  reach: { label: "ให้คนเห็นมากที่สุด (การเข้าถึง)", desc: "แสดงให้คนไม่ซ้ำกันเห็นมากที่สุดในงบที่มี เหมาะกับประกาศ เปิดร้าน", group: "การรับรู้", objective: "OUTCOME_AWARENESS", goal: "REACH", needsPagePromo: true },
  impressions: { label: "ให้เห็นบ่อยที่สุด (จำนวนครั้งที่แสดง)", desc: "แสดงโฆษณาให้ได้จำนวนครั้งมากที่สุด คนเดิมอาจเห็นซ้ำหลายรอบ", group: "การรับรู้", objective: "OUTCOME_AWARENESS", goal: "IMPRESSIONS", needsPagePromo: true },
  ad_recall: { label: "ให้คนจำโฆษณาได้ (การจดจำแบรนด์)", desc: "หาคนที่มีแนวโน้มจำโฆษณานี้ได้ เหมาะกับสร้างแบรนด์", group: "การรับรู้", objective: "OUTCOME_AWARENESS", goal: "AD_RECALL_LIFT", needsPagePromo: true },
  engagement: { label: "ให้คนกดไลก์ คอมเมนต์ แชร์ (การมีส่วนร่วม)", desc: "หาคนที่ชอบกดไลก์ คอมเมนต์ แชร์โพสต์ ช่วยให้โพสต์ดูน่าเชื่อถือ", group: "การมีส่วนร่วม", objective: "OUTCOME_ENGAGEMENT", goal: "POST_ENGAGEMENT", destination: "ON_POST", needsPagePromo: true },
  messages: { label: "ให้คนทักแชท (ข้อความ)", desc: "หาคนที่มีแนวโน้มกดทักแชท Messenger เหมาะกับร้านที่ปิดการขายในแชท", group: "การมีส่วนร่วม", objective: "OUTCOME_ENGAGEMENT", goal: "CONVERSATIONS", destination: "MESSENGER", cta: "MESSAGE_PAGE", needsPagePromo: true },
  video_views: { label: "ให้คนดูวิดีโอ (ยอดวิว)", desc: "หาคนที่ดูวิดีโอจนจบหรืออย่างน้อย 15 วินาที ใช้ได้กับโพสต์วิดีโอเท่านั้น", group: "การมีส่วนร่วม", objective: "OUTCOME_ENGAGEMENT", goal: "THRUPLAY", destination: "ON_VIDEO", needsPagePromo: true, needs: "video" },
  page_likes: { label: "ให้คนกดถูกใจเพจ (ผู้ติดตามเพจ)", desc: "หาคนที่มีแนวโน้มกดถูกใจเพจ เพิ่มผู้ติดตาม", group: "การมีส่วนร่วม", objective: "OUTCOME_ENGAGEMENT", goal: "PAGE_LIKES", destination: "ON_PAGE", cta: "LIKE_PAGE", needsPagePromo: true },
  traffic: { label: "ให้คนคลิกลิงก์ (คลิกไปเว็บไซต์)", desc: "หาคนที่ชอบกดลิงก์ ได้จำนวนคลิกมากที่สุด ต้องใส่ลิงก์เว็บไซต์", group: "เข้าเว็บไซต์", objective: "OUTCOME_TRAFFIC", goal: "LINK_CLICKS", cta: "LEARN_MORE", needsPagePromo: false, needs: "link" },
  landing_page_views: { label: "ให้คนเข้าถึงหน้าเว็บจริง (ดูหน้าเว็บ)", desc: "หาคนที่กดแล้วรอจนหน้าเว็บโหลดเสร็จ คลิกน้อยกว่าแต่คุณภาพดีกว่า ต้องใส่ลิงก์เว็บไซต์", group: "เข้าเว็บไซต์", objective: "OUTCOME_TRAFFIC", goal: "LANDING_PAGE_VIEWS", cta: "LEARN_MORE", needsPagePromo: false, needs: "link" },
  pixel_lead: { label: "ให้คนกดปุ่มในหน้าคั่น (วัดด้วยพิกเซล)", desc: "หาคนที่มีแนวโน้มกดปุ่มไปร้านค้าในหน้าคั่นของเรา ต้องใส่ลิงก์หน้าคั่นและเลือกพิกเซล", group: "เข้าเว็บไซต์", objective: "OUTCOME_LEADS", goal: "OFFSITE_CONVERSIONS", destination: "WEBSITE", cta: "LEARN_MORE", needsPagePromo: false, needs: "pixel", pixelEvent: "LEAD" },
} as const satisfies Record<string, Strategy>;
export type StrategyKey = keyof typeof STRATEGIES;
const STRATEGY_KEYS = Object.keys(STRATEGIES) as [StrategyKey, ...StrategyKey[]];

export const BoostRequestSchema = z.object({
  accountId: z.string().optional(),
  postId: z.string().min(3),
  pageId: z.string().min(1),
  postMessage: z.string().default(""),
  postType: z.string().optional(),
  engagement: z.object({ likes: z.number(), comments: z.number(), shares: z.number() }).optional(),
  organicNote: z.string().max(300).optional(),
  dailyBudget: z.number().positive(),
  days: z.number().int().min(1).max(90).default(7),
  goal: z.string().max(1000).default(""),
  /** จุดประสงค์ที่ผู้ใช้เลือกเอง – "auto" = ให้ AI เลือกจากเป้าหมายที่พิมพ์ */
  strategy: z.enum(["auto", ...STRATEGY_KEYS]).default("auto"),
  pixelId: z.string().regex(/^\d{5,20}$/).optional().or(z.literal("")),
  countries: z.array(z.string()).default(["TH"]),
  linkUrl: z.string().url().optional().or(z.literal("")),
});
export type BoostRequest = z.infer<typeof BoostRequestSchema>;

const AiPlanSchema = z.object({
  strategy: z.enum(STRATEGY_KEYS).describe("วิธียิงที่ตรงกับเป้าหมายของผู้ใช้ที่สุด"),
  why: z.string().describe("เหตุผลที่เลือกวิธีนี้ 1-3 ประโยค ภาษาไทยง่าย ๆ"),
  audience_summary: z.string().describe("สรุปกลุ่มเป้าหมายเป็นภาษาคน 1-2 ประโยค"),
  use_broad: z.boolean().describe("true = เป้ากว้าง ให้ Meta หาคนเอง (Advantage+ audience) เหมาะกับงบน้อยหรือสินค้าทั่วไป"),
  age_min: z.number().int().min(18).max(65),
  age_max: z.number().int().min(18).max(65),
  genders: z.array(z.enum(["male", "female"])).describe("ว่าง = ทุกเพศ"),
  interest_keywords: z.array(z.string()).max(6).describe("คำค้น interest ภาษาอังกฤษที่ Meta มีจริง เช่น Cooking, Skin care ว่างได้ถ้า use_broad"),
  expectation: z.string().describe("สิ่งที่ควรคาดหวังจากงบและระยะเวลานี้ แบบไม่การันตีตัวเลข"),
  warnings: z.array(z.string()).max(4).describe("ข้อควรระวัง เช่น งบน้อยเกินไป โพสต์ไม่มีปุ่ม"),
  campaign_name: z.string().max(80),
});
export type AiBoostPlan = z.infer<typeof AiPlanSchema>;

export const BoostPlanSchema = z.object({
  strategy: z.enum(STRATEGY_KEYS),
  why: z.string(),
  audienceSummary: z.string(),
  expectation: z.string(),
  warnings: z.array(z.string()),
  campaignName: z.string().min(1).max(120),
  targeting: z.record(z.string(), z.unknown()),
  interests: z.array(z.object({ id: z.string(), name: z.string() })),
  byAI: z.boolean(),
});
export type BoostPlan = z.infer<typeof BoostPlanSchema> & { policy?: PolicyResult };

/** ข้อความที่ต้องผ่านการตรวจกฎก่อนยิง: ข้อความในโพสต์และเป้าหมายที่ผู้ใช้พิมพ์ */
export function boostPolicy(req: Pick<BoostRequest, "postMessage" | "goal">): PolicyResult {
  return checkPolicy(`${req.postMessage}\n${req.goal}`);
}

/** ทางสำรองเมื่อไม่มี AI: เดาวิธียิงจากคำในเป้าหมาย */
export function guessStrategy(goal: string, hasLink: boolean, postType?: string): StrategyKey {
  const g = goal.toLowerCase();
  if (/ทัก|แชท|inbox|ข้อความ|สอบถาม|message|chat|สั่งซื้อ|ขาย|ยอดขาย|ลูกค้า/.test(g)) return "messages";
  if (hasLink && /เว็บ|คลิก|ลิงก์|web|click|link|เข้าชม/.test(g)) return "traffic";
  if (/ดูคลิป|ดูวิดีโอ|ยอดวิว|view|video/.test(g) && (postType || "").includes("video")) return "video_views";
  if (/ไลก์|ไลค์|คอมเมนต์|แชร์|มีส่วนร่วม|engage|like|share/.test(g)) return "engagement";
  if (/รู้จัก|เห็น|เข้าถึง|รับรู้|reach|aware|เปิดร้าน|ประชาสัมพันธ์/.test(g)) return "reach";
  return "engagement";
}

/** เหตุผลที่ใช้วิธียิงนี้ไม่ได้กับคำขอนี้ (undefined = ใช้ได้) */
export function strategyBlocker(key: StrategyKey, req: Pick<BoostRequest, "linkUrl" | "postType" | "pixelId">): string | undefined {
  const st: Strategy = STRATEGIES[key];
  if ((st.needs === "link" || st.needs === "pixel") && !req.linkUrl) return "ต้องใส่ลิงก์เว็บไซต์ก่อน";
  if (st.needs === "pixel" && !req.pixelId) return "ต้องเลือกพิกเซลก่อน";
  if (st.needs === "video" && !(req.postType || "").toLowerCase().includes("video")) return "ใช้ได้กับโพสต์วิดีโอเท่านั้น";
  return undefined;
}

function sanitize(plan: { strategy: StrategyKey; warnings: string[] }, req: BoostRequest) {
  // วิธีที่ AI เลือกต้องทำได้จริงกับโพสต์นี้ ถ้าไม่ได้ให้ถอยมาแบบที่ใกล้ที่สุด
  const blocker = strategyBlocker(plan.strategy, req);
  if (!blocker) return;
  const fallback: StrategyKey = plan.strategy === "pixel_lead" && req.linkUrl ? "traffic" : "engagement";
  plan.warnings.push(`เลือก "${STRATEGIES[plan.strategy].label}" ไม่ได้ (${blocker}) จึงเปลี่ยนเป็น "${STRATEGIES[fallback].label}" แทน`);
  plan.strategy = fallback;
}

export async function planBoost(client: MetaClient, req: BoostRequest, ctx: { currency: string; minDailyBudget: number; useAI?: boolean }): Promise<BoostPlan> {
  const warnings: string[] = [];
  if (req.dailyBudget < ctx.minDailyBudget) warnings.push(`งบต่อวันต่ำกว่าขั้นต่ำโดยประมาณของ Meta (${ctx.minDailyBudget} ${ctx.currency}) อาจสร้างไม่ผ่าน`);

  // ผู้ใช้เลือกจุดประสงค์เอง: ต้องทำได้จริง ไม่เปลี่ยนให้เงียบ ๆ
  const chosen = req.strategy !== "auto" ? req.strategy : null;
  if (chosen) {
    const blocker = strategyBlocker(chosen, req);
    if (blocker) throw new Error(`จุดประสงค์ "${STRATEGIES[chosen].label}" ยังใช้ไม่ได้: ${blocker}`);
  } else if (req.goal.trim().length < 2) {
    throw new Error("เลือกจุดประสงค์ หรือพิมพ์สิ่งที่อยากได้ให้ AI เลือกให้");
  }

  let ai: AiBoostPlan | null = null;
  if (ctx.useAI !== false && process.env.ANTHROPIC_API_KEY) {
    try {
      ai = await askJSON({
        schema: AiPlanSchema,
        effort: "low", // ต้องตอบให้ทันภายในเวลาจำกัดของ serverless
        maxTokens: 4000,
        user: `ผู้ใช้ต้องการยิงแอด Facebook จากโพสต์ที่มีอยู่แล้วของเพจ เลือกวิธียิงและกลุ่มเป้าหมายให้เหมาะที่สุด

${chosen ? `ผู้ใช้เลือกวิธียิงเองแล้ว: ${chosen} (${STRATEGIES[chosen].label}) ให้ตอบ strategy เป็นค่านี้ แล้วเลือกกลุ่มเป้าหมายให้เหมาะกับวิธีนี้\n` : ""}เป้าหมายที่ผู้ใช้พิมพ์: "${req.goal || "(ไม่ได้พิมพ์)"}"
พิกเซล: ${req.pixelId ? "มี" : "ไม่มี"}
งบ: ${req.dailyBudget} ${ctx.currency}/วัน เป็นเวลา ${req.days} วัน (รวม ${req.dailyBudget * req.days})
ประเทศ: ${req.countries.join(", ")}
ลิงก์เว็บไซต์: ${req.linkUrl || "ไม่มี"}
ชนิดโพสต์: ${req.postType || "ไม่ทราบ"}
ยอดเดิมของโพสต์: ${req.engagement ? `ไลก์ ${req.engagement.likes} คอมเมนต์ ${req.engagement.comments} แชร์ ${req.engagement.shares}` : "ไม่ทราบ"}
ผลตอบรับเทียบโพสต์อื่นของเพจ: ${req.organicNote || "ไม่ทราบ"}
ข้อความในโพสต์:
"""${req.postMessage.slice(0, 1500)}"""

วิธียิงที่เลือกได้ (strategy):
${STRATEGY_KEYS.map((k) => `- ${k}: ${STRATEGIES[k].desc}`).join("\n")}

หลักคิด:
- ถ้าเป้าหมายคือยอดขายและไม่มีเว็บ ร้านไทยส่วนใหญ่ปิดการขายในแชท ให้เลือก messages
- งบน้อยกว่า 200 ต่อวัน ควรใช้เป้ากว้าง (use_broad=true) และอย่าแคบอายุเกินไป เพื่อให้ระบบเรียนรู้ได้
- ครีเอทีฟคือตัวกำหนดกลุ่มเป้าหมาย ใช้ interest เฉพาะเมื่อสินค้าเฉพาะกลุ่มชัดเจน
- อายุต่ำสุดที่ยิงได้ในไทยคือ 20 ปี
- ถ้าผลตอบรับของโพสต์นี้ต่ำกว่าโพสต์อื่นของเพจ ให้เตือนใน warnings ว่าควรลองโพสต์ที่คนตอบรับดีกว่า เพราะเงินช่วยขยายสิ่งที่เวิร์กอยู่แล้ว ไม่ได้ช่วยโพสต์ที่นิ่ง
- อย่าการันตีตัวเลขผลลัพธ์`,
      });
    } catch (e) {
      warnings.push(`AI ตอบไม่สำเร็จ ใช้ค่าเริ่มต้นแทน (${(e as Error).message.slice(0, 80)})`);
    }
  }

  const plan = {
    strategy: chosen ?? ai?.strategy ?? guessStrategy(req.goal, !!req.linkUrl, req.postType),
    warnings: [...warnings, ...(ai?.warnings ?? [])],
  };
  if (!chosen) sanitize(plan, req);

  // แปลงคำค้น interest เป็นของจริงใน Meta
  const interests: Array<{ id: string; name: string }> = [];
  if (ai && !ai.use_broad) {
    for (const kw of ai.interest_keywords) {
      try {
        const found = await client.searchInterests(kw, 3);
        const best = found.find((f) => f.name.toLowerCase() === kw.toLowerCase()) || found[0];
        if (best && !interests.some((i) => i.id === best.id)) interests.push({ id: best.id, name: best.name });
      } catch {
        /* ข้ามคำที่หาไม่เจอ */
      }
    }
  }
  const policy = boostPolicy(req);
  const floor = Math.max(minTargetAge(req.countries), policy.minAge);
  const ageMin = Math.max(floor, ai ? Math.min(ai.age_min, ai.age_max) : floor);
  const ageMax = Math.max(ageMin, ai ? Math.max(ai.age_min, ai.age_max) : 65);
  const targeting: TargetingSpec = {
    geo_locations: { countries: req.countries },
    age_min: ageMin,
    age_max: ageMax,
    genders: ai && ai.genders.length === 1 ? [ai.genders[0] === "male" ? 1 : 2] : undefined,
    flexible_spec: interests.length ? [{ interests }] : undefined,
    targeting_automation: { advantage_audience: interests.length ? 0 : 1 },
  };

  return {
    strategy: plan.strategy,
    why: (chosen && ai?.strategy !== chosen ? `คุณเลือกจุดประสงค์นี้เอง: ${STRATEGIES[chosen].desc}` : ai?.why) ?? `เลือกจากคำในเป้าหมายของคุณ: ${STRATEGIES[plan.strategy].label} (ยังไม่ได้ใช้ AI เพราะไม่ได้ตั้งค่า key หรือ AI ตอบไม่ทัน)`,
    audienceSummary: ai?.audience_summary ?? `คนในประเทศ ${req.countries.join(", ")} อายุ ${floor}-65 ทุกเพศ ให้ระบบของ Meta หาคนที่เหมาะเอง`,
    expectation: ai?.expectation ?? "ช่วง 3-7 วันแรกระบบยังเรียนรู้ ตัวเลขจะแกว่ง ควรรอให้ครบก่อนตัดสิน",
    warnings: plan.warnings,
    campaignName: (ai?.campaign_name || `ยิงโพสต์ - ${STRATEGIES[plan.strategy].label}`).slice(0, 80),
    targeting: targeting as unknown as Record<string, unknown>,
    interests,
    byAI: !!ai,
    policy,
  };
}

export class PolicyBlockedError extends Error {}

export interface BoostLaunchResult {
  campaignId: string;
  adsetId: string;
  creativeId: string;
  adId: string;
  status: "ACTIVE" | "PAUSED";
}

/** สร้าง campaign → ad set → creative จากโพสต์ → ad */
export async function launchBoost(
  client: MetaClient,
  p: { accountId: string; currency: string; req: BoostRequest; plan: BoostPlan; status: "ACTIVE" | "PAUSED" },
): Promise<BoostLaunchResult> {
  const st: Strategy = STRATEGIES[p.plan.strategy];
  const { req, plan } = p;
  const blocker = strategyBlocker(p.plan.strategy, req);
  if (blocker) throw new Error(`จุดประสงค์ "${st.label}" ยังใช้ไม่ได้: ${blocker}`);
  // ตรวจกฎซ้ำที่ฝั่งเซิร์ฟเวอร์ทุกครั้ง: โฆษณาที่ผิดกฎชัดเจนจะไม่ถูกสร้าง ไม่ว่าหน้าจอจะส่งอะไรมา
  const policy = boostPolicy(req);
  const blocks = policy.findings.filter((f) => f.severity === "block");
  if (blocks.length) throw new PolicyBlockedError(`ยิงโฆษณานี้ไม่ได้ เพราะผิดกฎโฆษณา: ${blocks.map((f) => `${f.title} ("${f.match}")`).join(", ")} ระบบจึงไม่สร้างโฆษณาให้ และไม่มีการตัดเงิน`);
  const end = new Date(Date.now() + req.days * 86400000).toISOString();
  // Meta บังคับแนบตัวตนผู้ลงโฆษณาในบางบัญชี: ใช้ค่าเดียวกับ ad set ล่าสุดของบัญชี
  const regulation = await client.latestRegulation(p.accountId).catch(() => undefined);
  const campaign = await client.createCampaign(p.accountId, { name: plan.campaignName, objective: st.objective, currency: p.currency, status: p.status });
  try {
    const adset = await client.createAdSet(p.accountId, {
      name: `${plan.campaignName} - กลุ่มเป้าหมาย`,
      campaignId: campaign.id,
      dailyBudget: req.dailyBudget,
      currency: p.currency,
      optimizationGoal: st.goal,
      targeting: plan.targeting as unknown as TargetingSpec,
      promotedObject: st.pixelEvent ? { pixel_id: req.pixelId, custom_event_type: st.pixelEvent } : st.needsPagePromo ? { page_id: req.pageId } : undefined,
      destinationType: st.destination,
      status: p.status,
      endTime: end,
      regulation,
    });
    const creative = await client.createPostCreative(p.accountId, {
      name: `${plan.campaignName} - โพสต์`,
      pageId: req.pageId,
      objectStoryId: req.postId,
      callToAction: st.cta,
      link: st.needs === "link" || st.needs === "pixel" ? req.linkUrl || undefined : undefined,
      messenger: p.plan.strategy === "messages",
    });
    const ad = await client.createAd(p.accountId, { name: `${plan.campaignName} - โฆษณา`, adsetId: adset.id, creativeId: creative.id, status: p.status });
    return { campaignId: campaign.id, adsetId: adset.id, creativeId: creative.id, adId: ad.id, status: p.status };
  } catch (e) {
    // สร้างไม่ครบ: ลบแคมเปญเปล่าที่ค้างไว้ จะได้ไม่เหลือแคมเปญที่ไม่มีโฆษณาในบัญชี
    const cleaned = await client.deleteEntity(campaign.id, "campaign").then(() => true, () => false);
    const err = e as Error;
    err.message = `สร้างโฆษณาไม่สำเร็จ ${cleaned ? "(ลบแคมเปญที่สร้างค้างไว้ให้แล้ว)" : `(มีแคมเปญเปล่าค้างอยู่ รหัส ${campaign.id} ลบเองได้ใน Ads Manager)`}: ${err.message}`;
    throw err;
  }
}

export type { PagePost };
