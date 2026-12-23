import { handler, ok } from "@/lib/api";
import { requireAccount } from "@/lib/accounts";
import { getSnapshot } from "@/lib/snapshot-cache";
import { reviewAds, type AdVerdict } from "@/lib/automation/ad-review";
import { structureHealth } from "@/lib/automation/andromeda";
import { prisma } from "@/lib/db";

export const maxDuration = 60;

export interface MonitorRow {
  id: string;
  name: string;
  campaignName?: string;
  adsetId?: string;
  status: "ACTIVE" | "PAUSED" | "OTHER";
  statusLabel: string;
  verdict: AdVerdict | "off";
  reason: string;
  canPause: boolean;
  spend: number;
  results: number;
  resultType: string;
  cpa: number;
  ctr: number;
  frequency: number;
  impressions: number;
  trend: number | null; // ต้นทุนต่อผลลัพธ์เทียบช่วงก่อนหน้า (%) ค่าบวก = แพงขึ้น
  pendingActionId?: string;
}

const STATUS_TH: Record<string, string> = {
  ACTIVE: "กำลังวิ่ง", PAUSED: "หยุดอยู่", CAMPAIGN_PAUSED: "แคมเปญหยุด", ADSET_PAUSED: "ชุดโฆษณาหยุด", PENDING_REVIEW: "รอ Meta ตรวจ",
  IN_PROCESS: "กำลังประมวลผล", DISAPPROVED: "ไม่ผ่านการอนุมัติ", WITH_ISSUES: "มีปัญหา", ARCHIVED: "เก็บถาวร", PREAPPROVED: "ผ่านเบื้องต้น", PENDING_BILLING_INFO: "รอข้อมูลการชำระเงิน",
};

/** มอนิเตอร์โฆษณารายชิ้น: สถานะ ตัวเลข คำตัดสิน และคำสั่งที่รออนุมัติ */
export const GET = handler(async (req) => {
  const sp = new URL(req.url).searchParams;
  const days = Math.min(30, Math.max(3, Number(sp.get("days") || 7)));
  const { account, client, settings } = await requireAccount(sp.get("accountId"));
  const { snapshot, cachedAt } = await getSnapshot(account, client, days, { fresh: sp.get("fresh") === "1" });
  const reviews = new Map(reviewAds(snapshot.ads, { minSpend: settings.minSpendToJudge, targetCpa: settings.targetCpa }).map((r) => [r.id, r]));
  const pending = await prisma.actionLog.findMany({ where: { accountId: account.id, status: "pending", entityType: "ad" }, select: { id: true, entityId: true } });
  const pendingBy = new Map(pending.map((p) => [p.entityId, p.id]));
  const rows: MonitorRow[] = snapshot.ads.map((a) => {
    const eff = (a.effectiveStatus || a.status || "").toUpperCase();
    const r = reviews.get(a.id);
    const m = a.metrics;
    const prev = a.prevMetrics;
    const trend = prev && prev.cpa > 0 && m.cpa > 0 ? Math.round((m.cpa / prev.cpa - 1) * 100) : null;
    return {
      id: a.id, name: a.name, campaignName: a.campaignName, adsetId: a.adsetId,
      status: eff === "ACTIVE" ? "ACTIVE" : (a.status || "").toUpperCase() === "PAUSED" ? "PAUSED" : "OTHER",
      statusLabel: STATUS_TH[eff] || eff || "ไม่ทราบ",
      verdict: r?.verdict ?? "off",
      reason: r?.reason ?? (eff === "DISAPPROVED" ? "Meta ไม่อนุมัติโฆษณานี้ เปิดดูเหตุผลใน Ads Manager" : "ไม่ได้วิ่งอยู่ จึงไม่ได้ประเมิน"),
      canPause: r?.canPause ?? false,
      spend: m.spend, results: m.results, resultType: m.resultType, cpa: m.cpa, ctr: m.ctr, frequency: m.frequency, impressions: m.impressions,
      trend, pendingActionId: pendingBy.get(a.id),
    };
  });
  const order: Record<string, number> = { loser: 0, fatigue: 1, winner: 2, ok: 3, wait: 4, off: 5 };
  rows.sort((x, y) => order[x.verdict] - order[y.verdict] || y.spend - x.spend);
  return ok({ structure: structureHealth(snapshot.adsets, snapshot.ads, days), rows, cachedAt, currency: account.currency, days, automation: { enabled: settings.enabled, mode: settings.mode, manageAds: settings.manageAds } });
});
