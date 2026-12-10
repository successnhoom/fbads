import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewAds } from "../lib/automation/ad-review";
import { isFresh, SNAPSHOT_TTL_MS } from "../lib/snapshot-cache";
import { emptyMetrics } from "../lib/meta/insights";
import type { EntityWithMetrics } from "../lib/meta/types";

function ad(id: string, adsetId: string, spend: number, results: number, extra: Partial<EntityWithMetrics["metrics"]> = {}, status = "ACTIVE"): EntityWithMetrics {
  return { id, name: id, level: "ad", adsetId, status, effectiveStatus: status, metrics: { ...emptyMetrics("purchase"), spend, results, cpa: results ? spend / results : 0, impressions: 10000, clicks: 100, ctr: 1, frequency: 1.5, ...extra } };
}
const opts = { minSpend: 300, targetCpa: 100 };
const get = (rs: ReturnType<typeof reviewAds>, id: string) => rs.find((r) => r.id === id)!;

test("ตัดสินโฆษณารายชิ้นเทียบกับเพื่อนใน ad set เดียวกัน", () => {
  const rs = reviewAds([ad("win", "s1", 600, 12), ad("lose", "s1", 600, 3), ad("new", "s1", 100, 0), ad("dead", "s2", 800, 0), ad("solo", "s3", 700, 0), ad("off", "s1", 900, 0, {}, "PAUSED")], opts);
  assert.equal(get(rs, "win").verdict, "winner");
  assert.equal(get(rs, "lose").verdict, "loser");
  assert.equal(get(rs, "lose").canPause, true);
  assert.equal(get(rs, "new").verdict, "wait");
  assert.equal(get(rs, "dead").verdict, "loser");
  assert.equal(get(rs, "dead").canPause, false); // โฆษณาเดียวใน ad set ห้ามเสนอหยุด
  assert.match(get(rs, "solo").reason, /เพิ่มตัวใหม่ก่อนหยุด/);
  assert.equal(rs.find((r) => r.id === "off"), undefined); // ตัวที่หยุดอยู่แล้วไม่นำมาตัดสิน
  assert.equal(rs[0].verdict, "loser"); // เรียงสิ่งที่ต้องจัดการขึ้นก่อน
});

test("ความถี่สูงถือว่าล้า และโฆษณาการรับรู้เทียบด้วย CTR ไม่ใช่ต้นทุนต่อผลลัพธ์", () => {
  const rs = reviewAds([ad("tired", "s1", 500, 10, { frequency: 4.2 }), ad("r1", "s2", 400, 40000, { resultType: "reach", ctr: 0.9, clicks: 90 }), ad("r2", "s2", 400, 40000, { resultType: "reach", ctr: 0.1, clicks: 10 })], opts);
  assert.equal(get(rs, "tired").verdict, "fatigue");
  assert.equal(get(rs, "r1").verdict, "winner");
  assert.equal(get(rs, "r2").verdict, "loser");
});

test("ข้อมูลที่จำไว้ใช้ได้ 15 นาที", () => {
  const now = Date.parse("2026-12-10T10:00:00Z");
  assert.equal(isFresh("2026-12-10T09:50:00Z", now), true);
  assert.equal(isFresh("2026-12-10T09:44:00Z", now), false);
  assert.equal(isFresh(undefined, now), false);
  assert.equal(isFresh("bad", now), false);
  assert.equal(SNAPSHOT_TTL_MS, 15 * 60 * 1000);
});
