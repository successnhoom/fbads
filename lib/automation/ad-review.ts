/**
 * ตัดสินโฆษณารายชิ้น (ครีเอทีฟ) ภายใน ad set เดียวกัน – pure functions ทดสอบได้
 * หลักจาก meta-ads-decision-system: ตัดสินเมื่อมีข้อมูลพอ, เทียบกับเพื่อนใน ad set เดียวกัน,
 * ไม่หยุดตัวที่ยังทำงานได้โดยไม่มีตัวแทน, ความถี่สูง = ล้า
 */
import type { EntityWithMetrics } from "@/lib/meta/types";
import type { ProposedAction } from "./rules";

export type AdVerdict = "winner" | "loser" | "fatigue" | "wait" | "ok";
export interface AdReview {
  id: string;
  name: string;
  adsetId?: string;
  campaignName?: string;
  verdict: AdVerdict;
  reason: string;
  canPause: boolean; // เสนอให้หยุดได้อย่างปลอดภัย (มีโฆษณาอื่นใน ad set ที่ยังวิ่งอยู่)
  spend: number;
  results: number;
  cpa: number;
  ctr: number;
  frequency: number;
  impressions: number;
  resultType: string;
}

const isActive = (e: EntityWithMetrics) => (e.effectiveStatus || e.status || "").toUpperCase() === "ACTIVE";

export function reviewAds(ads: EntityWithMetrics[], opts: { minSpend: number; targetCpa?: number | null }): AdReview[] {
  const out: AdReview[] = [];
  const byAdset = new Map<string, EntityWithMetrics[]>();
  for (const a of ads.filter(isActive)) {
    const k = a.adsetId || "none";
    if (!byAdset.has(k)) byAdset.set(k, []);
    byAdset.get(k)!.push(a);
  }
  for (const group of byAdset.values()) {
    const spend = group.reduce((s, a) => s + a.metrics.spend, 0);
    const results = group.reduce((s, a) => s + a.metrics.results, 0);
    const imps = group.reduce((s, a) => s + a.metrics.impressions, 0);
    const clicks = group.reduce((s, a) => s + a.metrics.clicks, 0);
    const avgCpa = results ? spend / results : 0;
    const avgCtr = imps ? (clicks / imps) * 100 : 0;
    for (const a of group) {
      const m = a.metrics;
      const reach = m.resultType === "reach"; // การรับรู้: เทียบด้วย CTR แทนต้นทุนต่อผลลัพธ์
      const others = group.filter((x) => x.id !== a.id && x.metrics.spend > 0).length;
      const base = { id: a.id, name: a.name, adsetId: a.adsetId, campaignName: a.campaignName, spend: m.spend, results: m.results, cpa: m.cpa, ctr: m.ctr, frequency: m.frequency, impressions: m.impressions, resultType: m.resultType };
      let verdict: AdVerdict = "ok";
      let reason = "ผลใกล้เคียงค่าเฉลี่ยของ ad set";
      if (m.spend < opts.minSpend) {
        verdict = "wait";
        reason = `ใช้จ่ายเพียง ${Math.round(m.spend)} ยังไม่ถึง ${opts.minSpend} ข้อมูลยังไม่พอตัดสิน`;
      } else if (m.frequency >= 3.5) {
        verdict = "fatigue";
        reason = `คนเดิมเห็นซ้ำเฉลี่ย ${m.frequency.toFixed(1)} ครั้ง เริ่มล้า ควรเตรียมครีเอทีฟใหม่มาแทน`;
      } else if (!reach && m.results === 0 && m.spend >= (opts.targetCpa ? opts.targetCpa * 3 : opts.minSpend * 2)) {
        verdict = "loser";
        reason = `ใช้ไป ${Math.round(m.spend)} โดยไม่มีผลลัพธ์เลย`;
      } else if (!reach && group.length > 1 && avgCpa > 0 && m.results > 0 && m.cpa >= avgCpa * 1.5) {
        verdict = "loser";
        reason = `ต้นทุนต่อผลลัพธ์ ${Math.round(m.cpa)} แพงกว่าค่าเฉลี่ยของ ad set (${Math.round(avgCpa)}) ${(m.cpa / avgCpa).toFixed(1)} เท่า`;
      } else if (!reach && group.length > 1 && avgCpa > 0 && m.results >= 3 && m.cpa <= avgCpa * 0.8) {
        verdict = "winner";
        reason = `ต้นทุนต่อผลลัพธ์ ${Math.round(m.cpa)} ถูกกว่าค่าเฉลี่ยของ ad set ${Math.round((1 - m.cpa / avgCpa) * 100)}% ควรทำครีเอทีฟแนวเดียวกันเพิ่ม`;
      } else if (reach && group.length > 1 && avgCtr > 0 && m.ctr >= avgCtr * 1.5) {
        verdict = "winner";
        reason = `CTR ${m.ctr.toFixed(2)}% สูงกว่าค่าเฉลี่ยของ ad set ${(m.ctr / avgCtr).toFixed(1)} เท่า`;
      } else if (reach && group.length > 1 && avgCtr > 0 && m.ctr <= avgCtr * 0.5) {
        verdict = "loser";
        reason = `CTR ${m.ctr.toFixed(2)}% ต่ำกว่าครึ่งของค่าเฉลี่ยใน ad set`;
      }
      // หยุดได้ก็ต่อเมื่อยังมีโฆษณาอื่นใน ad set เดียวกันทำงานอยู่ (ไม่ปล่อยให้ ad set ว่าง)
      const canPause = verdict === "loser" && others >= 1;
      if (verdict === "loser" && !canPause) reason += " แต่เป็นโฆษณาเดียวใน ad set จึงควรเพิ่มตัวใหม่ก่อนหยุด";
      out.push({ ...base, verdict, reason, canPause });
    }
  }
  const order: Record<AdVerdict, number> = { loser: 0, fatigue: 1, winner: 2, ok: 3, wait: 4 };
  return out.sort((a, b) => order[a.verdict] - order[b.verdict] || b.spend - a.spend);
}

/**
 * โฆษณารายชิ้นที่ออโต้เมชันควรหยุด: เฉพาะตัวแพ้ที่หยุดได้อย่างปลอดภัย
 * ข้ามตัวที่อยู่ใน ad set ซึ่งกำลังจะถูกหยุดทั้งชุด และตัวที่มีคำสั่งหยุดค้างรออนุมัติอยู่แล้ว
 * และไม่หยุดจนเหลือ 0 ชิ้นใน ad set (เก็บตัวที่ดีที่สุดไว้เสมอ)
 */
export function adPauseProposals(reviews: AdReview[], skip: { adsetIds?: Set<string>; adIds?: Set<string> } = {}): ProposedAction[] {
  const remaining = new Map<string, number>();
  for (const r of reviews) remaining.set(r.adsetId || "none", (remaining.get(r.adsetId || "none") || 0) + 1);
  const out: ProposedAction[] = [];
  for (const r of reviews) {
    const k = r.adsetId || "none";
    if (r.verdict !== "loser" || !r.canPause) continue;
    if (skip.adIds?.has(r.id) || (r.adsetId && skip.adsetIds?.has(r.adsetId))) continue;
    if ((remaining.get(k) || 0) <= 1) continue;
    remaining.set(k, (remaining.get(k) || 0) - 1);
    out.push({ entityType: "ad", entityId: r.id, entityName: r.name, actionType: "pause", reason: `โฆษณารายชิ้น: ${r.reason}`, confidence: 0.7, signals: ["ad_loser"] });
  }
  return out;
}
