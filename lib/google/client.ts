/**
 * ตัวเชื่อม Google Ads ผ่าน Pipeboard (https://google-ads.mcp.pipeboard.co/) – ใช้ Pipeboard API token ตัวเดียวกับ Meta
 *
 * ตรวจกับบริการจริงเมื่อ 2026-12-23 (76 tools) สิ่งที่ยืนยันแล้ว:
 * - create_google_ads_campaign / ad_group / responsive_search_ad สร้างในสถานะ PAUSED เป็นค่าเริ่มต้น
 * - งบและราคาประมูลใช้หน่วย micros (1 บาท = 1,000,000)
 * - ไม่มี tool ลบแคมเปญโดยตรง → ใช้ execute_google_ads_mutate (campaigns remove)
 * - ภาษาไทย = language constant 1044, ประเทศไทยใส่เป็น geo_target_country_code "TH"
 */
import { isDemoMode } from "@/lib/env";
import { decrypt } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { PIPEBOARD_PREFIX } from "@/lib/meta/pipeboard";

const DEFAULT_URL = "https://google-ads.mcp.pipeboard.co/";
export const MICROS = 1_000_000;
export const LANG_THAI = "1044";
export const LANG_ENGLISH = "1000";
/** เพดานราคาต่อคลิกเริ่มต้น (บาท) ของแบบการรับรู้ เมื่อผู้ใช้ไม่ได้กำหนด */
export const SHARE_DEFAULT_CEILING = 20;

type Json = Record<string, unknown>;

export class GoogleAdsError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

export interface GCustomer { id: string; name: string; currency: string }
export interface GCampaign {
  id: string; name: string; status: string; type: string; dailyBudget: number;
  impressions: number; clicks: number; cost: number; conversions: number; ctr: number; cpc: number;
}
export interface GBilling { ok: boolean; remaining: number | null; note: string }
export interface KeywordIdea { text: string; searches: number; competition: string; bidLow: number | null; bidHigh: number | null }
export interface GKeyword { text: string; matchType: "EXACT" | "PHRASE" | "BROAD" }
export interface SearchCampaignInput {
  name: string; dailyBudget: number; bidding: "TARGET_SPEND" | "MAXIMIZE_CONVERSIONS" | "MANUAL_CPC" | "TARGET_IMPRESSION_SHARE"; maxCpc?: number;
  locations?: string[]; negatives: string[]; callouts?: string[];
  adGroups: Array<{ name: string; keywords: GKeyword[]; headlines: string[]; descriptions: string[] }>;
  finalUrl: string; path1?: string; path2?: string;
  status: "ENABLED" | "PAUSED";
}
export interface SearchCampaignResult { campaignId: string; adGroupIds: string[]; adIds: string[]; status: "ENABLED" | "PAUSED"; keywordsCreated: number; warnings: string[] }

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

function parseBody(text: string, contentType: string): Json {
  if (!contentType.includes("text/event-stream")) return JSON.parse(text) as Json;
  const lines = text.split(/\r?\n/).filter((l) => l.startsWith("data:"));
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const j = JSON.parse(lines[i].slice(5).trim());
      if (j && (j.result !== undefined || j.error !== undefined)) return j;
    } catch { /* ข้ามบรรทัดที่ไม่ใช่ JSON */ }
  }
  throw new GoogleAdsError("Pipeboard ตอบกลับในรูปแบบที่อ่านไม่ได้");
}

/** ดึงข้อความ error ที่คนอ่านรู้เรื่องจากคำตอบของ tool */
export function toolError(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Json;
  if (d.success === false || d.error) {
    const e = d.error;
    const msg = typeof e === "string" ? e : e && typeof e === "object" ? String((e as Json).message || JSON.stringify(e)) : String(d.message || "ไม่ทราบสาเหตุ");
    const details = d.details ? ` ${typeof d.details === "string" ? d.details : JSON.stringify(d.details)}` : "";
    return (msg + details).slice(0, 1200);
  }
  return null;
}

export class GoogleAdsClient {
  private url = process.env.PIPEBOARD_GOOGLE_MCP_URL || DEFAULT_URL;
  private id = 0;
  private session: string | null = null;
  constructor(private token: string) {}

  private async rpc(method: string, params?: Json, notification = false): Promise<Json | null> {
    const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${this.token}` };
    if (this.session) headers["mcp-session-id"] = this.session;
    let res: Response;
    try {
      res = await fetch(this.url, { method: "POST", headers, cache: "no-store", body: JSON.stringify({ jsonrpc: "2.0", method, ...(params ? { params } : {}), ...(notification ? {} : { id: ++this.id }) }) });
    } catch (e) {
      throw new GoogleAdsError(`เชื่อมต่อ Pipeboard (Google Ads) ไม่ได้: ${(e as Error).message}`, 502);
    }
    this.session = res.headers.get("mcp-session-id") || this.session;
    if (notification) return null;
    const text = await res.text();
    if (res.status === 401 || res.status === 403) throw new GoogleAdsError("Pipeboard ปฏิเสธ token สำหรับ Google Ads ตรวจว่าเชื่อมบัญชี Google Ads ในหน้า Pipeboard แล้ว และ token ยังใช้ได้", 401);
    if (res.status === 402 || res.status === 429) throw new GoogleAdsError("ใช้โควตาของ Pipeboard ครบแล้ว รอรอบถัดไปหรืออัปเกรดแผน", 429);
    try { return parseBody(text, res.headers.get("content-type") || ""); } catch (e) {
      if (e instanceof GoogleAdsError) throw e;
      throw new GoogleAdsError(`Pipeboard ตอบกลับไม่ใช่ JSON (HTTP ${res.status})`);
    }
  }

  /** เรียก tool หนึ่งตัว คืน JSON ที่ tool ตอบ และโยน error เป็นข้อความที่อ่านได้ */
  async tool<T = Json>(name: string, args: Json): Promise<T> {
    const clean = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    let body = await this.rpc("tools/call", { name, arguments: clean });
    const rpcErr = body?.error as { message?: string } | undefined;
    if (rpcErr && /initiali|session/i.test(rpcErr.message || "")) {
      await this.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ai-ads-expert", version: "1.0.0" } });
      await this.rpc("notifications/initialized", undefined, true).catch(() => null);
      body = await this.rpc("tools/call", { name, arguments: clean });
    }
    if (body?.error) throw new GoogleAdsError(`Google Ads (${name}): ${(body.error as { message?: string }).message || "error"}`);
    const result = body?.result as { content?: Array<{ type: string; text?: string }>; isError?: boolean } | undefined;
    const text = result?.content?.find((c) => c.type === "text")?.text || "";
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* ข้อความธรรมดา */ }
    const err = toolError(data) || (result?.isError ? String(text).slice(0, 1200) : null);
    if (err) throw new GoogleAdsError(`Google Ads (${name}): ${err}`, 400);
    return data as T;
  }

  async customers(): Promise<GCustomer[]> {
    const r = await this.tool<{ customers?: Array<Json> }>("list_google_ads_customers", {});
    return (r.customers || []).map((c) => ({ id: String(c.id), name: String(c.name || c.descriptive_name || c.id), currency: String(c.currency_code || "THB") }));
  }

  async billing(customerId: string): Promise<GBilling> {
    try {
      const r = await this.tool<Json>("get_google_ads_billing_status", { customer_id: customerId });
      const finite = r.spending_limit_type === "FINITE";
      const remaining = finite ? num(r.remaining) : null;
      if (!r.active_billing_setup) return { ok: false, remaining, note: "บัญชี Google Ads นี้ยังไม่ได้ตั้งค่าการชำระเงิน โฆษณาจะยังไม่วิ่ง" };
      if (finite && remaining !== null && remaining <= 0) return { ok: false, remaining, note: "ยอดเงินในบัญชี Google Ads หมดแล้ว (วงเงินที่เติมไว้ถูกใช้ครบ) ต้องเติมเงินใน Google Ads ก่อน โฆษณาจึงจะวิ่ง" };
      return { ok: true, remaining, note: finite ? `ยอดเงินคงเหลือในบัญชีประมาณ ${remaining}` : "การชำระเงินพร้อมใช้งาน" };
    } catch (e) {
      return { ok: true, remaining: null, note: `ตรวจสถานะการชำระเงินไม่ได้ (${(e as Error).message.slice(0, 120)})` };
    }
  }

  /** แคมเปญที่ยังไม่ถูกลบ พร้อมตัวเลขตามช่วงเวลา (ใช้ GAQL คำสั่งเดียว เพื่อให้ได้ทั้งสถานะและตัวเลข) */
  async campaigns(customerId: string, range = "LAST_7_DAYS"): Promise<GCampaign[]> {
    const q = `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE campaign.status != 'REMOVED' AND segments.date DURING ${range}`;
    const r = await this.tool<{ results?: Array<Json> }>("execute_google_ads_gaql_query", { customer_id: customerId, query: q });
    // แคมเปญที่ยังไม่มีการแสดงผลในช่วงนี้จะไม่อยู่ในผลที่มี segments.date จึงดึงรายชื่อแยกอีกครั้ง
    const all = await this.tool<{ results?: Array<Json> }>("execute_google_ads_gaql_query", { customer_id: customerId, query: "SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED'" });
    const metrics = new Map((r.results || []).map((x) => [String((x.campaign as Json)?.id), (x.metrics || {}) as Json]));
    return (all.results || []).map((x) => {
      const c = (x.campaign || {}) as Json;
      const m = metrics.get(String(c.id)) || {};
      const imps = num(m.impressions), clicks = num(m.clicks), cost = num(m.costMicros) / MICROS;
      return { id: String(c.id), name: String(c.name), status: String(c.status), type: String(c.advertisingChannelType || ""), dailyBudget: num((x.campaignBudget as Json)?.amountMicros) / MICROS,
        impressions: imps, clicks, cost, conversions: num(m.conversions), ctr: imps ? (clicks / imps) * 100 : 0, cpc: clicks ? cost / clicks : 0 };
    });
  }

  async keywordIdeas(customerId: string, seeds: string[], pageUrl?: string, limit = 40): Promise<KeywordIdea[]> {
    const r = await this.tool<{ results?: Array<Json> }>("get_google_ads_keyword_ideas", {
      customer_id: customerId, seed_keywords: seeds.slice(0, 20), page_url: pageUrl, country_codes: ["TH"], language: LANG_THAI, page_size: limit,
    });
    return (r.results || []).map((k) => ({ text: String(k.text), searches: num(k.avg_monthly_searches), competition: String(k.competition || ""), bidLow: k.low_top_of_page_bid == null ? null : num(k.low_top_of_page_bid), bidHigh: k.high_top_of_page_bid == null ? null : num(k.high_top_of_page_bid) }));
  }

  async setCampaignStatus(customerId: string, campaignId: string, status: "ENABLED" | "PAUSED") {
    await this.tool(status === "ENABLED" ? "enable_google_ads_campaign" : "pause_google_ads_campaign", { customer_id: customerId, campaign_id: campaignId });
  }

  async setCampaignBudget(customerId: string, campaignId: string, dailyBudget: number) {
    await this.tool("update_google_ads_campaign", { customer_id: customerId, campaign_id: campaignId, budget_amount_micros: Math.round(dailyBudget * MICROS) });
  }

  async removeCampaign(customerId: string, campaignId: string) {
    await this.tool("execute_google_ads_mutate", { customer_id: customerId, resource_type: "campaigns", operations: [{ remove: `customers/${customerId}/campaigns/${campaignId}` }] });
  }

  /**
   * สร้างแคมเปญ Search ครบชุด: แคมเปญ (หยุดไว้) → ภาษา/พื้นที่ → กลุ่มโฆษณา → คีย์เวิร์ด → คำกันออก → โฆษณา → เปิด (ถ้าขอ)
   * แคมเปญถูกสร้างแบบหยุดไว้เสมอ แล้วเปิดเป็นขั้นสุดท้าย เพื่อไม่ให้มีช่วงที่วิ่งโดยยังไม่ครบ
   * ถ้าขั้นใดพัง จะลบแคมเปญที่สร้างค้างไว้
   */
  async createSearchCampaign(customerId: string, p: SearchCampaignInput): Promise<SearchCampaignResult> {
    const warnings: string[] = [];
    // tool สร้างแคมเปญไม่มีช่องเพดานราคาที่ "ส่วนแบ่งการแสดงผล" บังคับ จึงสร้างเป็นคุมราคาเองก่อน แล้วสลับกลยุทธ์ด้วย mutate
    const share = p.bidding === "TARGET_IMPRESSION_SHARE";
    const created = await this.tool<{ campaign?: Json; warnings?: unknown[] }>("create_google_ads_campaign", {
      customer_id: customerId, name: p.name, budget_amount_micros: Math.round(p.dailyBudget * MICROS), status: "PAUSED",
      advertising_channel_type: "SEARCH", bidding_strategy_type: share ? "MANUAL_CPC" : p.bidding, geo_target_country_code: "TH",
      target_google_search: true, target_search_network: false, target_content_network: false, target_partner_search_network: false,
    });
    const campaignId = String(created.campaign?.id || "");
    if (!campaignId) throw new GoogleAdsError("Google Ads ไม่ได้คืนรหัสแคมเปญกลับมา");
    try {
      if (share) {
        await this.tool("execute_google_ads_mutate", { customer_id: customerId, resource_type: "campaigns", operations: [{
          update: { resourceName: `customers/${customerId}/campaigns/${campaignId}`, targetImpressionShare: { location: "ANYWHERE_ON_PAGE", locationFractionMicros: 900000, cpcBidCeilingMicros: Math.round((p.maxCpc || SHARE_DEFAULT_CEILING) * MICROS) } },
          updateMask: "target_impression_share.location,target_impression_share.location_fraction_micros,target_impression_share.cpc_bid_ceiling_micros",
        }] });
      }
      await this.tool("set_google_ads_language_targeting", { customer_id: customerId, campaign_id: campaignId, language_constants: [LANG_THAI, LANG_ENGLISH] });
      if (p.locations?.length) {
        try {
          await this.tool("set_google_ads_geo_targeting", { customer_id: customerId, campaign_id: campaignId, location_names: p.locations, country_code: "TH", locale: "th" });
          // มีพื้นที่เจาะจงแล้ว จึงเอาเป้าทั้งประเทศ (2764) ออก ไม่อย่างนั้นจะยังยิงทั้งประเทศ
          await this.tool("execute_google_ads_mutate", { customer_id: customerId, resource_type: "campaignCriteria", operations: [{ remove: `customers/${customerId}/campaignCriteria/${campaignId}~2764` }] });
        } catch (e) {
          warnings.push(`ตั้งพื้นที่เจาะจงไม่สำเร็จ จึงยิงทั้งประเทศไทยแทน (${(e as Error).message.slice(0, 140)})`);
        }
      }
      const adGroupIds: string[] = [];
      const adIds: string[] = [];
      let keywordsCreated = 0;
      for (const g of p.adGroups) {
        const ag = await this.tool<{ ad_group?: Json }>("create_google_ads_ad_group", {
          customer_id: customerId, campaign_id: campaignId, name: g.name.slice(0, 120), status: "ENABLED", type: "SEARCH_STANDARD",
          cpc_bid_micros: p.bidding === "MANUAL_CPC" && p.maxCpc ? Math.round(p.maxCpc * MICROS) : undefined,
        });
        const adGroupId = String(ag.ad_group?.id || "");
        if (!adGroupId) throw new GoogleAdsError("Google Ads ไม่ได้คืนรหัสกลุ่มโฆษณากลับมา");
        const kw = await this.tool<{ total_created?: number; errors?: Array<Json> }>("add_google_ads_keywords", {
          customer_id: customerId, ad_group_id: adGroupId, keywords: g.keywords.map((k) => ({ text: k.text, match_type: k.matchType })), default_status: "ENABLED",
        });
        if (!num(kw.total_created)) throw new GoogleAdsError(`เพิ่มคีย์เวิร์ดของกลุ่ม "${g.name}" ไม่ได้เลย: ${JSON.stringify(kw.errors || []).slice(0, 400)}`, 400);
        keywordsCreated += num(kw.total_created);
        if (kw.errors?.length) warnings.push(`คีย์เวิร์ด ${kw.errors.length} คำของกลุ่ม "${g.name}" ถูก Google ปฏิเสธ`);
        const ad = await this.tool<{ ad?: Json }>("create_google_ads_responsive_search_ad", {
          customer_id: customerId, ad_group_id: adGroupId, headlines: g.headlines, descriptions: g.descriptions, final_urls: [p.finalUrl], path1: p.path1, path2: p.path1 ? p.path2 : undefined, status: "ENABLED",
        });
        adGroupIds.push(adGroupId);
        adIds.push(String(ad.ad?.id || ad.ad?.ad_id || ""));
      }
      if (p.negatives.length) {
        await this.tool("add_google_ads_negative_keywords", { customer_id: customerId, campaign_id: campaignId, keywords: p.negatives.map((t) => ({ text: t, match_type: "PHRASE" })) })
          .catch((e) => warnings.push(`เพิ่มคำกันออกไม่สำเร็จ (${(e as Error).message.slice(0, 140)})`));
      }
      // ข้อความเสริมเป็นส่วนเพิ่ม ถ้าตัวใดไม่ผ่านไม่ต้องล้มทั้งแคมเปญ
      let calloutFails = 0;
      for (const text of p.callouts ?? []) {
        await this.tool("create_google_ads_callout", { customer_id: customerId, callout_text: text, campaign_id: campaignId }).catch(() => { calloutFails++; });
      }
      if (calloutFails) warnings.push(`ข้อความเสริม ${calloutFails} แบบเพิ่มไม่สำเร็จ เพิ่มเองได้ใน Google Ads`);
      if (p.status === "ENABLED") await this.setCampaignStatus(customerId, campaignId, "ENABLED");
      return { campaignId, adGroupIds, adIds, status: p.status, keywordsCreated, warnings };
    } catch (e) {
      const cleaned = await this.removeCampaign(customerId, campaignId).then(() => true, () => false);
      const err = e as Error;
      err.message = `สร้างโฆษณา Google ไม่สำเร็จ ${cleaned ? "(ลบแคมเปญที่สร้างค้างไว้ให้แล้ว)" : `(มีแคมเปญค้างอยู่ รหัส ${campaignId} ลบเองได้ใน Google Ads)`}: ${err.message}`;
      throw err;
    }
  }
}

/** token ของ Pipeboard: จาก env ก่อน ถ้าไม่มีใช้ของบัญชีโฆษณาที่เชื่อมผ่าน Pipeboard ไว้ */
async function pipeboardToken(): Promise<string | null> {
  if (process.env.PIPEBOARD_API_TOKEN) return process.env.PIPEBOARD_API_TOKEN;
  const accounts = await prisma.adAccount.findMany({ select: { accessTokenEnc: true } });
  for (const a of accounts) {
    try {
      const t = decrypt(a.accessTokenEnc);
      if (t.startsWith(PIPEBOARD_PREFIX)) return t.slice(PIPEBOARD_PREFIX.length);
    } catch { /* token ที่ถอดรหัสไม่ได้ ข้าม */ }
  }
  return null;
}

export async function googleClient(): Promise<{ client: GoogleAdsClient; customer: GCustomer; customers: GCustomer[] }> {
  let client: GoogleAdsClient;
  if (isDemoMode()) {
    const { GoogleAdsDemo } = await import("./demo");
    client = new GoogleAdsDemo();
  } else {
    const token = await pipeboardToken();
    if (!token) throw new GoogleAdsError("ยังไม่ได้ตั้งค่า Pipeboard token (PIPEBOARD_API_TOKEN) จึงเชื่อม Google Ads ไม่ได้", 400);
    client = new GoogleAdsClient(token);
  }
  const customers = await client.customers();
  if (!customers.length) throw new GoogleAdsError("ไม่พบบัญชี Google Ads ใน Pipeboard เชื่อมบัญชี Google Ads ที่หน้า pipeboard.co ก่อน", 400);
  const want = (process.env.GOOGLE_ADS_CUSTOMER_ID || "").replace(/\D/g, "");
  return { client, customer: customers.find((c) => c.id === want) || customers[0], customers };
}
