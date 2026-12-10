/**
 * เก็บภาพรวมบัญชีไว้ในฐานข้อมูล 15 นาที เพื่อลดจำนวนคำสั่งที่ส่งไป Meta / Pipeboard
 * (แดชบอร์ดหนึ่งครั้งใช้ราว 15 คำสั่ง และแต่ละ serverless instance ไม่แชร์หน่วยความจำกัน)
 * ใช้ตาราง InsightSnapshot ที่มีอยู่ (level = "cache") จึงไม่ต้องแก้ schema
 */
import type { AdAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { MetaClient } from "@/lib/meta/client";
import { loadAccountSnapshot, type AccountSnapshot } from "@/lib/meta/data";

export const SNAPSHOT_TTL_MS = 15 * 60 * 1000;
const LEVEL = "cache";

export interface CachedSnapshot {
  snapshot: AccountSnapshot;
  cachedAt: string; // เวลาที่ดึงจาก Meta จริง
  fromCache: boolean;
}

/** ตัดสินว่า cache ยังใช้ได้ไหม (pure – ทดสอบได้) */
export function isFresh(cachedAtIso: string | undefined, now = Date.now(), ttl = SNAPSHOT_TTL_MS) {
  if (!cachedAtIso) return false;
  const t = Date.parse(cachedAtIso);
  return Number.isFinite(t) && now - t >= 0 && now - t < ttl;
}

export async function getSnapshot(account: AdAccount, client: MetaClient, days: number, opts: { fresh?: boolean } = {}): Promise<CachedSnapshot> {
  const key = { accountId: account.id, date: "latest", level: LEVEL, entityId: `overview:${days}` };
  if (!opts.fresh) {
    const row = await prisma.insightSnapshot.findUnique({ where: { accountId_date_level_entityId: key } }).catch(() => null);
    if (row) {
      try {
        const parsed = JSON.parse(row.dataJson) as { cachedAt: string; snapshot: AccountSnapshot };
        if (isFresh(parsed.cachedAt)) return { snapshot: parsed.snapshot, cachedAt: parsed.cachedAt, fromCache: true };
      } catch {
        /* cache เสีย: ดึงใหม่ */
      }
    }
  }
  // ดึงชุดเต็มเสมอ (รวมโฆษณารายชิ้นและ breakdown) เพื่อให้ทุกหน้าใช้ cache ก้อนเดียวกัน
  const snapshot = await loadAccountSnapshot(client, account.id, account.currency, days, { withAds: true, withBreakdowns: true });
  const cachedAt = new Date().toISOString();
  const dataJson = JSON.stringify({ cachedAt, snapshot });
  await prisma.insightSnapshot
    .upsert({ where: { accountId_date_level_entityId: key }, update: { dataJson }, create: { ...key, dataJson } })
    .catch((e) => console.error("[snapshot-cache] save failed", (e as Error).message));
  return { snapshot, cachedAt, fromCache: false };
}

/** เรียกหลังมีการแก้ไขในบัญชี เพื่อให้ครั้งถัดไปดึงข้อมูลใหม่ */
export async function invalidateSnapshots(accountId: string) {
  await prisma.insightSnapshot.deleteMany({ where: { accountId, level: LEVEL } }).catch(() => undefined);
}
