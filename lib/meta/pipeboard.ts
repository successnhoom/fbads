/**
 * ตัวเชื่อมผ่าน Pipeboard (https://pipeboard.co) – บริการคนกลางที่ Meta อนุมัติแอปไว้แล้ว
 * ผู้ใช้ล็อกอิน Facebook ที่ Pipeboard แล้วนำ "Pipeboard API token" มาใส่ ไม่ต้องสร้าง Meta developer app เอง
 *
 * Pipeboard เปิดเป็น MCP server แบบ streamable HTTP (JSON-RPC 2.0) ที่ https://meta-ads.mcp.pipeboard.co/
 * คลาสนี้แปลงเมธอดของ MetaClient ให้เป็นการเรียก tool ของ Pipeboard
 *
 * ตรวจกับบริการจริงเมื่อ 2026-12-09 (143 tools): รองรับตัวเลขรายวัน (time_breakdown), pixel,
 * custom audience และ lookalike ข้อจำกัดที่เหลือ:
 * - ไม่มี tool ลบ campaign/ad set/ad โดยตรง → ใช้การตั้ง status = DELETED
 * - get_adsets ไม่มี cursor หน้าถัดไป → ดึงได้สูงสุด 500 ad set ต่อบัญชี
 * - การสร้างโฆษณาต้องมีรูปภาพ (URL หรือ hash)
 */
import { MetaApiError, MetaClient, pickRegulation, toMinor } from "./client";
import { normalizeTargeting } from "./types";
import type { AdRegulation, PagePost, MetaAd, MetaAdAccount, MetaAdSet, MetaCampaign, MetaInsightRow, ReachEstimate, TargetingInterest, TargetingSpec } from "./types";

export const PIPEBOARD_PREFIX = "pipeboard:";
const DEFAULT_URL = "https://meta-ads.mcp.pipeboard.co/";
const READ_CACHE_MS = 60_000;

const ADSET_FIELDS = "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,optimization_goal,billing_event,bid_amount,start_time,end_time";
const AD_FIELDS = "id,name,adset_id,campaign_id,status,effective_status,creative{id,name,thumbnail_url}";
const EXTRA_INSIGHT_FIELDS = ["objective", "purchase_roas"];

type Json = Record<string, unknown>;
export type EntityType = "campaign" | "adset" | "ad";

// cache การอ่าน (ลดจำนวนเครดิตที่ใช้กับ Pipeboard) – ต่อ process
const g = globalThis as unknown as { pipeboardCache?: Map<string, { at: number; value: unknown }> };
const cache = (g.pipeboardCache ??= new Map());

function parseSse(text: string): unknown {
  // streamable HTTP อาจตอบเป็น SSE: บรรทัด "data: {...}" – เอา JSON-RPC response ก้อนสุดท้าย
  const lines = text.split(/\r?\n/).filter((l) => l.startsWith("data:"));
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const j = JSON.parse(lines[i].slice(5).trim());
      if (j && (j.result !== undefined || j.error !== undefined)) return j;
    } catch {
      /* ข้ามบรรทัดที่ไม่ใช่ JSON */
    }
  }
  throw new MetaApiError("Pipeboard ตอบกลับในรูปแบบที่อ่านไม่ได้", { status: 502 });
}

export class PipeboardMetaClient extends MetaClient {
  private url: string;
  private sessionId: string | null = null;
  private rpcId = 0;

  constructor(private pbToken: string, private accountId?: string) {
    super("pipeboard");
    this.url = process.env.PIPEBOARD_MCP_URL || DEFAULT_URL;
  }

  // ---------- MCP transport ----------
  private async rpc(method: string, params?: Json, notification = false): Promise<{ body: Json | null; res: Response }> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${this.pbToken}`,
    };
    if (this.sessionId) headers["mcp-session-id"] = this.sessionId;
    let res: Response;
    try {
      res = await fetch(this.url, {
        method: "POST",
        headers,
        cache: "no-store",
        body: JSON.stringify({ jsonrpc: "2.0", method, ...(params ? { params } : {}), ...(notification ? {} : { id: ++this.rpcId }) }),
      });
    } catch (e) {
      const cause = (e as { cause?: { code?: string; message?: string } }).cause;
      throw new MetaApiError(`เชื่อมต่อ Pipeboard ไม่ได้: ${cause?.code || cause?.message || (e as Error).message}`, { status: 0 });
    }
    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;
    if (notification) return { body: null, res };
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new MetaApiError("Pipeboard ปฏิเสธ token (หมดอายุ ถูกเพิกถอน หรือไม่มีสิทธิ์) – สร้าง token ใหม่ที่ pipeboard.co/api-tokens", { status: res.status, code: 190 });
    }
    if (res.status === 402 || res.status === 429) {
      throw new MetaApiError("ใช้โควตาของ Pipeboard ครบแล้ว (แผนฟรีมีจำกัด) – รอรอบถัดไปหรืออัปเกรดแผนที่ pipeboard.co", { status: res.status });
    }
    let body: Json;
    try {
      body = (res.headers.get("content-type") || "").includes("text/event-stream") ? (parseSse(text) as Json) : (JSON.parse(text) as Json);
    } catch (e) {
      if (e instanceof MetaApiError) throw e;
      throw new MetaApiError(`Pipeboard ตอบกลับไม่ใช่ JSON (HTTP ${res.status})`, { status: res.status || 502 });
    }
    return { body, res };
  }

  private async initialize() {
    await this.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ai-ads-expert", version: "1.0.0" } });
    await this.rpc("notifications/initialized", undefined, true).catch(() => undefined);
  }

  /** เรียก tool หนึ่งตัว แล้วคืน JSON ที่ tool ตอบ */
  async tool<T = Json>(name: string, args: Json, opts: { cacheable?: boolean } = {}): Promise<T> {
    const clean = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    const key = `${this.pbToken.slice(-8)}|${name}|${JSON.stringify(clean)}`;
    if (opts.cacheable) {
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < READ_CACHE_MS) return hit.value as T;
    }
    let { body } = await this.rpc("tools/call", { name, arguments: clean });
    // เซิร์ฟเวอร์ที่ต้อง handshake ก่อน: initialize แล้วลองใหม่หนึ่งครั้ง
    const rpcErr = body?.error as { code?: number; message?: string } | undefined;
    if (rpcErr && !this.sessionId && /initializ|session/i.test(rpcErr.message || "")) {
      await this.initialize();
      ({ body } = await this.rpc("tools/call", { name, arguments: clean }));
    }
    const err2 = body?.error as { code?: number; message?: string } | undefined;
    if (err2) throw new MetaApiError(`Pipeboard: ${err2.message || "เรียก tool ไม่สำเร็จ"}`, { status: 502, code: err2.code });

    const result = (body?.result || {}) as { content?: Array<{ type: string; text?: string }>; structuredContent?: unknown; isError?: boolean };
    const text = result.content?.find((c) => c.type === "text")?.text;
    let data: unknown = result.structuredContent;
    if (text !== undefined) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { data: text };
      }
    }
    // บาง tool ห่อผลเป็น {"data": "<json string>"} หรือ {"result": "<json string>"}
    for (const k of ["data", "result"]) {
      const inner = (data as Json | undefined)?.[k];
      if (typeof inner === "string") {
        try {
          const parsed = JSON.parse(inner);
          if (parsed && typeof parsed === "object") data = parsed;
        } catch {
          /* เป็นข้อความธรรมดา */
        }
      }
    }
    const e = (data as Json | undefined)?.error;
    if (e || result.isError) {
      const eo = (typeof e === "object" && e ? e : {}) as { message?: string; code?: number; error_subcode?: number; error_user_msg?: string; details?: { error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string } } };
      const meta = eo.details?.error || eo;
      const message = typeof e === "string" ? e : meta.message || eo.message || text || "ไม่ทราบสาเหตุ";
      throw new MetaApiError(String(message).slice(0, 1500), { status: 400, code: meta.code, subcode: meta.error_subcode, userMessage: meta.error_user_msg });
    }
    if (opts.cacheable) cache.set(key, { at: Date.now(), value: data });
    return data as T;
  }

  private invalidate() {
    cache.clear();
  }

  /** ดึงทุกหน้าของ tool ที่ตอบ {data:[...], paging:{cursors:{after}, next}} */
  private async list<T>(name: string, args: Json, maxPages = 10): Promise<T[]> {
    const out: T[] = [];
    let after: string | undefined;
    for (let i = 0; i < maxPages; i++) {
      const page = await this.tool<{ data?: T[]; paging?: { cursors?: { after?: string }; next?: string } }>(name, { ...args, after }, { cacheable: true });
      out.push(...(Array.isArray(page?.data) ? page.data : Array.isArray(page) ? (page as unknown as T[]) : []));
      after = page?.paging?.next ? page.paging.cursors?.after : undefined;
      if (!after) break;
    }
    return out;
  }

  private acct(id?: string) {
    const a = id || this.accountId;
    if (!a) throw new Error("ไม่ทราบบัญชีโฆษณา");
    return a;
  }

  // ---------- บัญชี ----------
  override async me() {
    return { id: "pipeboard", name: "Pipeboard" };
  }

  override async adAccounts(): Promise<MetaAdAccount[]> {
    const rows = await this.list<Json>("get_ad_accounts", { limit: 200 }, 1);
    return rows
      .filter((r) => r.id || r.account_id)
      .map((r) => {
        const id = String(r.id || `act_${r.account_id}`);
        return {
          id: id.startsWith("act_") ? id : `act_${id}`,
          account_id: String(r.account_id || id.replace(/^act_/, "")),
          name: String(r.name || id),
          currency: String(r.currency || "THB"),
          timezone_name: String(r.timezone_name || "Asia/Bangkok"),
          account_status: Number(r.account_status ?? 1),
          business: r.business_name ? { id: String(r.business_id || ""), name: String(r.business_name) } : undefined,
        };
      });
  }

  override async adAccount(accountId: string) {
    const all = await this.adAccounts();
    const a = all.find((x) => x.id === accountId);
    if (!a) throw new Error("Pipeboard token นี้เข้าไม่ถึงบัญชีโฆษณานี้");
    return a;
  }

  override async pages() {
    if (!this.accountId) return [];
    const r = await this.tool<{ data?: Array<{ id: string; name?: string }>; pages?: Array<{ id: string; name?: string }> }>("get_account_pages", { account_id: this.accountId }, { cacheable: true }).catch(() => ({}) as { data?: []; pages?: [] });
    return (r.data || r.pages || []).filter((p) => p?.id).map((p) => ({ id: String(p.id), name: String(p.name || p.id) }));
  }
  override async pixels(accountId?: string) {
    const r = await this.tool<{ data?: Array<{ id: string; name?: string }> }>("get_pixels", { account_id: this.acct(accountId) }, { cacheable: true }).catch(() => ({}) as { data?: [] });
    return (r.data || []).filter((p) => p?.id).map((p) => ({ id: String(p.id), name: String(p.name || p.id) }));
  }
  override async customAudiences(accountId?: string) {
    const r = await this.tool<{ audiences?: Json[]; data?: Json[] }>("get_custom_audiences", { account_id: this.acct(accountId), limit: 100 }, { cacheable: true }).catch(() => ({}) as { audiences?: Json[]; data?: Json[] });
    return (r.audiences || r.data || [])
      .filter((a) => a?.id)
      .map((a) => ({ id: String(a.id), name: String(a.name || a.id), subtype: String(a.subtype || ""), approximate_count_lower_bound: a.approximate_count_lower_bound === undefined ? undefined : Number(a.approximate_count_lower_bound) }));
  }

  // ---------- โครงสร้าง ----------
  override async campaigns(accountId: string): Promise<MetaCampaign[]> {
    const rows = await this.list<MetaCampaign>("get_campaigns", { account_id: accountId, limit: 200 });
    return rows.filter((c) => c.status !== "DELETED" && c.status !== "ARCHIVED").map((c) => ({ ...c, effective_status: c.effective_status || c.status }));
  }

  override async adSets(accountId: string): Promise<MetaAdSet[]> {
    const [rows, camps] = await Promise.all([this.list<MetaAdSet>("get_adsets", { account_id: accountId, limit: 500, fields: ADSET_FIELDS }, 1), this.campaigns(accountId)]);
    const campStatus = new Map(camps.map((c) => [c.id, c.status]));
    return rows
      .filter((a) => a.status !== "DELETED" && a.status !== "ARCHIVED" && campStatus.has(a.campaign_id))
      .map((a) => ({
        ...a,
        // Pipeboard ไม่ส่ง effective_status ของ ad set → อนุมานจากสถานะแคมเปญแม่
        effective_status: a.effective_status || (a.status === "ACTIVE" && campStatus.get(a.campaign_id) !== "ACTIVE" ? "CAMPAIGN_PAUSED" : a.status),
      }));
  }

  override async ads(accountId: string): Promise<MetaAd[]> {
    const rows = await this.list<MetaAd>("get_ads", { account_id: accountId, limit: 200, fields: AD_FIELDS });
    return rows.filter((a) => a.status !== "DELETED" && a.status !== "ARCHIVED").map((a) => ({ ...a, effective_status: a.effective_status || a.status }));
  }

  // ---------- Insights ----------
  override async insights(
    accountId: string,
    opts: { level: "account" | "campaign" | "adset" | "ad"; since: string; until: string; daily?: boolean; breakdowns?: string[] },
  ): Promise<MetaInsightRow[]> {
    const base = { object_id: accountId, level: opts.level, breakdown: opts.breakdowns?.join(","), limit: 500, fields: EXTRA_INSIGHT_FIELDS };
    const call = (since: string, until: string) => this.list<MetaInsightRow>("get_insights", { ...base, time_range: { since, until } });

    if (opts.daily) {
      // รายวัน: time_breakdown=day ตอบเป็น { segmented_metrics: [{ period, metrics: row | row[] }] } (สูงสุด 90 วันต่อครั้ง)
      const r = await this.tool<{ segmented_metrics?: Array<{ period?: string; period_start?: string; metrics?: MetaInsightRow | MetaInsightRow[] }>; data?: MetaInsightRow[] }>(
        "get_insights",
        { ...base, time_range: { since: opts.since, until: opts.until }, time_breakdown: "day" },
        { cacheable: true },
      );
      if (Array.isArray(r?.segmented_metrics)) {
        const out: MetaInsightRow[] = [];
        for (const seg of r.segmented_metrics) {
          const day = seg.period_start || seg.period || opts.since;
          const rows = Array.isArray(seg.metrics) ? seg.metrics : seg.metrics ? [seg.metrics] : [];
          for (const row of rows) if (row && Object.keys(row).length) out.push({ ...row, date_start: row.date_start || day, date_stop: row.date_stop || day });
        }
        return out;
      }
      // เซิร์ฟเวอร์ที่ไม่รู้จัก time_breakdown: ระดับบัญชีเรียกทีละวัน ระดับอื่นคืนยอดรวมของช่วง
      if (opts.level === "account") {
        const out: MetaInsightRow[] = [];
        for (let d = new Date(`${opts.since}T00:00:00Z`), n = 0; d <= new Date(`${opts.until}T00:00:00Z`) && n < 31; d.setUTCDate(d.getUTCDate() + 1), n++) {
          const day = d.toISOString().slice(0, 10);
          out.push(...(await call(day, day)).map((x) => ({ ...x, date_start: x.date_start || day, date_stop: x.date_stop || day })));
        }
        return out;
      }
    }
    const rows = await call(opts.since, opts.until);
    return rows.map((r) => ({ ...r, date_start: r.date_start || opts.since, date_stop: r.date_stop || opts.until }));
  }

  // ---------- Targeting ----------
  override async searchInterests(q: string, limit = 15): Promise<TargetingInterest[]> {
    const r = await this.tool<{ data?: TargetingInterest[] }>("search_interests", { query: q, limit }, { cacheable: true });
    return Array.isArray(r?.data) ? r.data : [];
  }
  override async interestSuggestions(): Promise<TargetingInterest[]> {
    return [];
  }
  override async deliveryEstimate(accountId: string, targeting: TargetingSpec, optimizationGoal = "REACH"): Promise<ReachEstimate> {
    const r = await this.tool<Json>("estimate_audience_size", { account_id: accountId, targeting, optimization_goal: optimizationGoal }, { cacheable: true });
    const d = ((r.estimate_details as Json) || (Array.isArray(r.data) ? (r.data[0] as Json) : r) || {}) as Json;
    const lower = (d.users_lower_bound ?? d.estimate_mau_lower_bound ?? r.users_lower_bound) as number | undefined;
    const upper = (d.users_upper_bound ?? d.estimate_mau_upper_bound ?? r.users_upper_bound ?? r.estimated_audience_size) as number | undefined;
    return { users_lower_bound: lower ?? upper, users_upper_bound: upper ?? lower, estimate_ready: true };
  }

  // ---------- เขียน / แก้ไข ----------
  private async update(entityId: string, entityType: EntityType | undefined, fields: Json) {
    const order: EntityType[] = entityType ? [entityType] : ["adset", "campaign", "ad"];
    let lastErr: unknown;
    for (const t of order) {
      try {
        const idKey = t === "campaign" ? "campaign_id" : t === "adset" ? "adset_id" : "ad_id";
        await this.tool(`update_${t}`, { [idKey]: entityId, ...fields });
        this.invalidate();
        return { success: true };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  }

  override updateStatus(entityId: string, status: "ACTIVE" | "PAUSED", entityType?: EntityType) {
    return this.update(entityId, entityType, { status });
  }
  override updateDailyBudget(entityId: string, amount: number, currency: string, entityType?: EntityType) {
    if (entityType === "ad") throw new Error("โฆษณา (ad) ไม่มีงบของตัวเอง ปรับที่ ad set หรือแคมเปญ");
    return this.update(entityId, entityType, { daily_budget: toMinor(amount, currency) });
  }
  override updateName(entityId: string, name: string, entityType?: EntityType) {
    return this.update(entityId, entityType, { name });
  }
  override deleteEntity(entityId: string, entityType?: EntityType) {
    return this.update(entityId, entityType, { status: "DELETED" });
  }
  override updateTargeting(adsetId: string, targeting: TargetingSpec) {
    return this.update(adsetId, "adset", { targeting });
  }

  private idOf(r: Json, what: string): string {
    const id = (r.id || (r.data as Json | undefined)?.id || r[`${what}_id`] || (r.details as Json | undefined)?.id) as string | undefined;
    if (!id) throw new MetaApiError(`Pipeboard สร้าง ${what} แล้วแต่ไม่ได้ส่ง id กลับมา`, { status: 502 });
    return String(id);
  }

  override async createCampaign(accountId: string, p: { name: string; objective: string; dailyBudget?: number; currency: string; status?: "ACTIVE" | "PAUSED"; specialAdCategories?: string[] }) {
    const r = await this.tool<Json>("create_campaign", {
      account_id: accountId,
      name: p.name,
      objective: p.objective,
      status: p.status || "PAUSED",
      special_ad_categories: p.specialAdCategories || [],
      buying_type: "AUCTION",
      daily_budget: p.dailyBudget ? toMinor(p.dailyBudget, p.currency) : undefined,
      use_adset_level_budgets: !p.dailyBudget,
    });
    this.invalidate();
    return { id: this.idOf(r, "campaign") };
  }

  override async createAdSet(
    accountId: string,
    p: { name: string; campaignId: string; dailyBudget?: number; currency: string; optimizationGoal: string; billingEvent?: string; targeting: TargetingSpec; promotedObject?: Record<string, unknown>; destinationType?: string; status?: "ACTIVE" | "PAUSED"; startTime?: string; endTime?: string; regulation?: AdRegulation; dryRun?: boolean },
  ) {
    const r = await this.tool<Json>("create_adset", {
      account_id: accountId,
      campaign_id: p.campaignId,
      name: p.name,
      optimization_goal: p.optimizationGoal,
      billing_event: p.billingEvent || "IMPRESSIONS",
      bid_strategy: "LOWEST_COST_WITHOUT_CAP", // ไม่ระบุแล้ว Pipeboard ตอบว่าต้องใส่ bid amount
      status: p.status || "PAUSED",
      daily_budget: p.dailyBudget ? toMinor(p.dailyBudget, p.currency) : undefined,
      targeting: normalizeTargeting(p.targeting),
      promoted_object: p.promotedObject,
      destination_type: p.destinationType,
      start_time: p.startTime,
      end_time: p.endTime,
      regional_regulated_categories: p.regulation?.categories,
      regional_regulation_identities: p.regulation?.identities,
      dry_run: p.dryRun || undefined,
    });
    if (p.dryRun) return { id: "dry_run" };
    this.invalidate();
    return { id: this.idOf(r, "adset") };
  }

  override async createLinkAdCreative(
    accountId: string,
    p: { name: string; pageId: string; instagramUserId?: string; link: string; message: string; headline: string; description?: string; imageUrl?: string; imageHash?: string; callToAction?: string },
  ) {
    let imageHash = p.imageHash;
    if (!imageHash && p.imageUrl) {
      const up = await this.tool<Json>("upload_ad_image", { account_id: accountId, image_url: p.imageUrl });
      imageHash = (up.hash || up.image_hash || (up.images as Json | undefined)?.hash) as string | undefined;
    }
    if (!imageHash) throw new Error("การสร้างโฆษณาผ่าน Pipeboard ต้องมีรูปภาพ – ใส่ URL รูปในแบบฟอร์มวางแผนแคมเปญ");
    const r = await this.tool<Json>("create_ad_creative", {
      account_id: accountId,
      name: p.name,
      page_id: p.pageId,
      image_hash: imageHash,
      link_url: p.link,
      message: p.message,
      headline: p.headline,
      description: p.description,
      call_to_action_type: p.callToAction || "LEARN_MORE",
    });
    return { id: this.idOf(r, "creative") };
  }

  override async latestRegulation(accountId: string): Promise<AdRegulation | undefined> {
    const r = await this.tool<{ data?: Array<Record<string, unknown>> }>("get_adsets", { account_id: accountId, limit: 25, fields: "id,regional_regulated_categories,regional_regulation_identities" }, { cacheable: true });
    return pickRegulation(r.data || []);
  }

  override async pagePosts(pageId: string, accountId?: string, limit = 25): Promise<PagePost[]> {
    const r = await this.tool<{ results?: Array<{ page_id?: string; page_name?: string; posts?: Json[] }> }>(
      "get_facebook_posts",
      { page_id: pageId, account_id: accountId || this.accountId, time_range: "last_90d", limit: Math.min(50, limit), include_insights: false },
      { cacheable: true },
    );
    const out: PagePost[] = [];
    for (const pg of r.results || []) {
      for (const x of pg.posts || []) {
        const raw = String(x.post_id || x.id || "");
        if (!raw) continue;
        const pid = String(pg.page_id || pageId);
        out.push({
          id: raw.includes("_") ? raw : `${pid}_${raw}`,
          pageId: pid,
          pageName: pg.page_name,
          message: String(x.message || ""),
          createdTime: x.created_time as string | undefined,
          permalink: x.permalink_url as string | undefined,
          picture: x.full_picture as string | undefined,
          type: x.type as string | undefined,
          likes: Number(x.likes_count || 0),
          comments: Number(x.comments_count || 0),
          shares: Number(x.shares_count || 0),
        });
      }
    }
    return out;
  }

  override async createPostCreative(accountId: string, p: { name: string; pageId: string; objectStoryId: string; callToAction?: string; link?: string; messenger?: boolean; dryRun?: boolean }) {
    const r = await this.tool<Json>("create_existing_post_ad_creative", {
      account_id: accountId,
      page_id: p.pageId,
      object_story_id: p.objectStoryId,
      name: p.name,
      call_to_action_type: p.callToAction,
      link_url: p.link,
      app_destination: p.messenger ? "MESSENGER" : undefined,
      dry_run: p.dryRun || undefined,
    });
    if (p.dryRun) return { id: "dry_run" };
    return { id: this.idOf(r, "creative") };
  }

  override async createAd(accountId: string, p: { name: string; adsetId: string; creativeId: string; status?: "ACTIVE" | "PAUSED" }) {
    const r = await this.tool<Json>("create_ad", { account_id: accountId, name: p.name, adset_id: p.adsetId, creative_id: p.creativeId, status: p.status || "PAUSED" });
    this.invalidate();
    return { id: this.idOf(r, "ad") };
  }

  override async createLookalike(accountId: string, p: { name: string; sourceAudienceId: string; country: string; ratio?: number }) {
    const r = await this.tool<Json>("create_lookalike_audience", { account_id: accountId, name: p.name, origin_audience_id: p.sourceAudienceId, country: p.country, ratio: p.ratio ?? 0.01 });
    return { id: this.idOf(r, "audience") };
  }
}
