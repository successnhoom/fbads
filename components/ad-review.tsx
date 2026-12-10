"use client";
import { toast } from "sonner";
import { Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, useFetch } from "@/lib/client";
import { fmtMoney } from "@/lib/utils";
import type { AdReview } from "@/lib/automation/ad-review";

const LABEL: Record<string, [string, "success" | "danger" | "warning" | "muted" | "cyan"]> = {
  winner: ["🏆 ตัวเด่น ต่อยอด", "success"],
  loser: ["ควรหยุด", "danger"],
  fatigue: ["เริ่มล้า", "warning"],
  wait: ["รอข้อมูล", "muted"],
  ok: ["ปกติ", "cyan"],
};

/** การ์ดบนแดชบอร์ด: โฆษณารายชิ้น ตัวไหนควรหยุด ตัวไหนควรทำเพิ่ม */
export function AdReviewCard({ days, version, onChanged }: { days: number; version: number; onChanged: () => void }) {
  const { data, loading } = useFetch<{ reviews: AdReview[]; currency: string }>(`/api/ads/review?days=${Math.max(3, days)}`, [days, version]);
  const act = data?.reviews.filter((r) => r.verdict !== "ok" && r.verdict !== "wait") || [];
  const waiting = data?.reviews.filter((r) => r.verdict === "wait").length || 0;
  const pause = async (r: AdReview) => {
    if (!confirm(`หยุดโฆษณา "${r.name}" ?`)) return;
    try {
      await api(`/api/entities/${r.id}`, { method: "POST", json: { status: "PAUSED", name: r.name, entityType: "ad" } });
      toast.success("หยุดโฆษณาแล้ว");
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <div className="glass rounded-2xl p-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">โฆษณารายชิ้น: ตัวไหนควรหยุด ตัวไหนควรต่อยอด</h3>
        {!!data && <span className="text-xs text-muted-foreground">ตรวจ {data.reviews.length} ชิ้น{waiting ? ` · รอข้อมูล ${waiting}` : ""}</span>}
      </div>
      {loading && <p className="text-sm text-muted-foreground">กำลังวิเคราะห์...</p>}
      {data && !act.length && <p className="text-sm text-muted-foreground">ยังไม่มีชิ้นไหนที่ต้องจัดการ {data.reviews.length ? "โฆษณาที่วิ่งอยู่ผลใกล้เคียงกันหรือข้อมูลยังไม่พอ" : "ไม่มีโฆษณาที่กำลังวิ่ง"}</p>}
      <div className="grid gap-2 lg:grid-cols-2">
        {act.map((r) => {
          const [label, variant] = LABEL[r.verdict];
          return (
            <div key={r.id} className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.campaignName}</div>
                </div>
                <Badge variant={variant}>{label}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{r.reason}</p>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span>ใช้ {fmtMoney(r.spend, data!.currency)} · ผลลัพธ์ {r.results.toLocaleString("th-TH")} · CTR {r.ctr.toFixed(2)}%</span>
                {r.canPause && <Button size="sm" variant="outline" onClick={() => pause(r)}><Pause /> หยุดชิ้นนี้</Button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
