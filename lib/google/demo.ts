/** โหมดสาธิตของ Google Ads: จำลองบัญชีในหน่วยความจำ ไม่เรียกบริการจริง */
import { GoogleAdsClient, type GBilling, type GCampaign, type GCustomer, type KeywordIdea, type SearchCampaignInput, type SearchCampaignResult } from "./client";

const g = globalThis as unknown as { googleDemo?: GCampaign[] };
const state = (g.googleDemo ??= [
  { id: "g1", name: "Search - เซรั่มวิตามินซี", status: "ENABLED", type: "SEARCH", dailyBudget: 300, impressions: 5240, clicks: 312, cost: 1840, conversions: 14, ctr: 5.95, cpc: 5.9 },
  { id: "g2", name: "Search - คอลลาเจน (หยุดอยู่)", status: "PAUSED", type: "SEARCH", dailyBudget: 200, impressions: 0, clicks: 0, cost: 0, conversions: 0, ctr: 0, cpc: 0 },
]);

export class GoogleAdsDemo extends GoogleAdsClient {
  constructor() { super("demo"); }
  async customers(): Promise<GCustomer[]> { return [{ id: "0000000000", name: "บัญชีสาธิต Google Ads", currency: "THB" }]; }
  async billing(): Promise<GBilling> { return { ok: true, remaining: null, note: "โหมดสาธิต ไม่มีการตัดเงินจริง" }; }
  async campaigns(): Promise<GCampaign[]> { return state.map((c) => ({ ...c })); }
  async keywordIdeas(_c: string, seeds: string[]): Promise<KeywordIdea[]> {
    const base = seeds[0] || "สินค้า";
    return [["", 2400, 3.2, 9.5], [" ราคา", 880, 2.1, 6.4], [" ยี่ห้อไหนดี", 590, 1.8, 5.2], [" ราคาถูก", 320, 1.5, 4.8], [" รีวิว", 260, 1.1, 3.9], [" ซื้อที่ไหน", 110, 2.4, 7.1]]
      .map(([s, n, lo, hi]) => ({ text: `${base}${s}`, searches: n as number, competition: "HIGH", bidLow: lo as number, bidHigh: hi as number }));
  }
  async setCampaignStatus(_c: string, id: string, status: "ENABLED" | "PAUSED") { const c = state.find((x) => x.id === id); if (c) c.status = status; }
  async setCampaignBudget(_c: string, id: string, budget: number) { const c = state.find((x) => x.id === id); if (c) c.dailyBudget = budget; }
  async removeCampaign(_c: string, id: string) { const i = state.findIndex((x) => x.id === id); if (i >= 0) state.splice(i, 1); }
  async createSearchCampaign(_c: string, p: SearchCampaignInput): Promise<SearchCampaignResult> {
    const id = `g${Date.now()}`;
    state.unshift({ id, name: p.name, status: p.status, type: "SEARCH", dailyBudget: p.dailyBudget, impressions: 0, clicks: 0, cost: 0, conversions: 0, ctr: 0, cpc: 0 });
    return { campaignId: id, adGroupIds: p.adGroups.map((_, i) => `${id}-ag${i}`), adIds: p.adGroups.map((_, i) => `${id}-ad${i}`), status: p.status, keywordsCreated: p.adGroups.reduce((s, g) => s + g.keywords.length, 0), warnings: [] };
  }
}
