/**
 * ตรวจโครงสร้างบัญชีว่าเข้ากับระบบคัดเลือกโฆษณาของ Meta (Andromeda) แค่ไหน – pure functions ทดสอบได้
 *
 * Andromeda คือขั้นคัดโฆษณาที่จับคู่ "ครีเอทีฟ" กับ "คน" ก่อนเข้าประมูล สิ่งที่เราคุมได้จึงมี 3 เรื่อง:
 * 1) มีครีเอทีฟแนวคิดต่างกันให้ระบบเลือกมากพอ 2) ไม่ซอยชุดโฆษณาจนแต่ละชุดได้ข้อมูลไม่พอเรียนรู้
 * 3) เติมครีเอทีฟใหม่ก่อนตัวเดิมล้า ตัวเลขเกณฑ์เป็นแนวทางจาก meta-ads-decision-system ไม่ใช่ค่าที่ Meta ประกาศ
 */
import type { EntityWithMetrics } from "@/lib/meta/types";

export interface StructureFinding {
  level: "good" | "warn" | "bad";
  title: string;
  detail: string;
  action: string;
}
export interface StructureHealth {
  score: number; // 0-100
  findings: StructureFinding[];
  stats: { activeAdsets: number; activeAds: number; avgAdsPerAdset: number; fatigueSpendShare: number };
}

const isActive = (e: EntityWithMetrics) => (e.effectiveStatus || e.status || "").toUpperCase() === "ACTIVE";
/** Meta ใช้ราว 50 ผลลัพธ์ต่อสัปดาห์ต่อชุดโฆษณาเป็นเกณฑ์ออกจากช่วงเรียนรู้ */
const LEARNING_RESULTS_PER_WEEK = 50;

export function structureHealth(adsets: EntityWithMetrics[], ads: EntityWithMetrics[], days: number): StructureHealth {
  const liveAds = ads.filter(isActive);
  const liveSets = adsets.filter(isActive);
  const findings: StructureFinding[] = [];
  const adsBySet = new Map<string, EntityWithMetrics[]>();
  for (const a of liveAds) adsBySet.set(a.adsetId || "none", [...(adsBySet.get(a.adsetId || "none") || []), a]);
  const setCount = adsBySet.size;
  const avg = setCount ? liveAds.length / setCount : 0;
  const totalSpend = liveAds.reduce((s, a) => s + a.metrics.spend, 0);
  const tiredSpend = liveAds.filter((a) => a.metrics.frequency >= 3.5).reduce((s, a) => s + a.metrics.spend, 0);
  const fatigueShare = totalSpend ? tiredSpend / totalSpend : 0;
  const stats = { activeAdsets: liveSets.length || setCount, activeAds: liveAds.length, avgAdsPerAdset: Math.round(avg * 10) / 10, fatigueSpendShare: Math.round(fatigueShare * 100) };
  if (!liveAds.length) return { score: 0, findings: [{ level: "warn", title: "ยังไม่มีโฆษณาที่กำลังวิ่ง", detail: "ไม่มีข้อมูลให้ประเมินโครงสร้าง", action: "เริ่มจาก 1 แคมเปญ 1 ชุดโฆษณา เป้ากว้าง และครีเอทีฟ 3-6 แนวคิด" }], stats };

  let score = 100;
  // 1) ความหลากหลายของครีเอทีฟ
  const solo = [...adsBySet.values()].filter((g) => g.length === 1).length;
  if (solo) {
    score -= Math.min(35, 15 + solo * 5);
    findings.push({ level: solo === setCount ? "bad" : "warn", title: `${solo} จาก ${setCount} ชุดโฆษณามีโฆษณาแค่ชิ้นเดียว`, detail: "ระบบจับคู่ครีเอทีฟกับคนเป็นรายชิ้น มีชิ้นเดียวเท่ากับให้ระบบเลือกได้ทางเดียว และถ้าชิ้นนั้นล้าจะไม่มีตัวแทน", action: "เพิ่มโฆษณาในชุดเดิมให้มี 3-6 ชิ้นที่ต่างกันจริง (คนละมุมขาย คนละรูปแบบ) ไม่ใช่แค่เปลี่ยนคำ" });
  } else {
    findings.push({ level: "good", title: "ทุกชุดโฆษณามีครีเอทีฟมากกว่าหนึ่งชิ้น", detail: `เฉลี่ย ${stats.avgAdsPerAdset} ชิ้นต่อชุด`, action: "เติมแนวคิดใหม่สม่ำเสมอ และปล่อยให้ระบบเลือกใช้งบกับชิ้นที่ดีเอง" });
  }

  // 2) ซอยชุดโฆษณาจนข้อมูลไม่พอเรียนรู้
  const byCampaign = new Map<string, EntityWithMetrics[]>();
  for (const s of liveSets) byCampaign.set(s.campaignId || "none", [...(byCampaign.get(s.campaignId || "none") || []), s]);
  const need = (LEARNING_RESULTS_PER_WEEK * days) / 7;
  let starvedCampaigns = 0;
  let starvedSets = 0;
  for (const sets of byCampaign.values()) {
    const starved = sets.filter((s) => s.metrics.resultType !== "reach" && s.metrics.spend > 0 && s.metrics.results < need);
    if (sets.length >= 2 && starved.length >= 2) { starvedCampaigns++; starvedSets += starved.length; }
  }
  if (starvedCampaigns) {
    score -= Math.min(30, 10 + starvedSets * 5);
    findings.push({ level: "warn", title: `${starvedSets} ชุดโฆษณาได้ผลลัพธ์ไม่ถึงเกณฑ์เรียนรู้`, detail: `Meta ต้องการราว ${LEARNING_RESULTS_PER_WEEK} ผลลัพธ์ต่อสัปดาห์ต่อชุดเพื่อออกจากช่วงเรียนรู้ แคมเปญที่แบ่งงบหลายชุดทำให้แต่ละชุดได้ข้อมูลไม่พอ ต้นทุนจึงแกว่ง`, action: "รวมชุดที่เป้าคล้ายกันให้เหลือน้อยชุด เป้ากว้างขึ้น แล้วให้ครีเอทีฟเป็นตัวแยกกลุ่มคนแทน" });
  }

  // 3) ครีเอทีฟล้า
  if (fatigueShare >= 0.4) {
    score -= 25;
    findings.push({ level: "bad", title: `งบ ${stats.fatigueSpendShare}% อยู่กับโฆษณาที่คนเห็นซ้ำเกิน 3.5 ครั้ง`, detail: "เมื่อคนเดิมเห็นซ้ำมาก ระบบจะหาคนใหม่ให้ชิ้นเดิมได้ยากขึ้นและต้นทุนเพิ่ม", action: "เพิ่มครีเอทีฟแนวคิดใหม่เข้าชุดเดิม ไม่ต้องปิดตัวเก่าจนกว่าตัวใหม่จะได้ผล" });
  } else if (fatigueShare >= 0.15) {
    score -= 10;
    findings.push({ level: "warn", title: `งบ ${stats.fatigueSpendShare}% อยู่กับโฆษณาที่เริ่มล้า`, detail: "ยังไม่วิกฤต แต่ควรเตรียมครีเอทีฟชุดถัดไป", action: "เตรียมครีเอทีฟใหม่ 2-3 แนวคิดไว้แทน" });
  }

  // 4) งบต่อชิ้นน้อยเกินจนตัดสินไม่ได้
  const perAdDaily = totalSpend / days / liveAds.length;
  if (liveAds.length >= 8 && perAdDaily < 30) {
    score -= 10;
    findings.push({ level: "warn", title: "โฆษณาเยอะเกินงบ", detail: `เฉลี่ยชิ้นละ ${Math.round(perAdDaily)} ต่อวัน แต่ละชิ้นจึงได้ข้อมูลช้า`, action: "หยุดชิ้นที่แพ้ชัดเจน หรือเพิ่มงบ ให้แต่ละชิ้นมีโอกาสได้ผลลัพธ์พอตัดสิน" });
  }
  return { score: Math.max(0, score), findings, stats };
}
