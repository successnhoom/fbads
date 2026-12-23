"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Bot, Check, Pause, Play, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui/misc";
import { api, useFetch } from "@/lib/client";
import { cn, fmtMoney } from "@/lib/utils";
import type { MonitorRow } from "@/app/api/monitor/route";
import type { StructureHealth } from "@/lib/automation/andromeda";

const VERDICT: Record<MonitorRow["verdict"], [string, "success" | "danger" | "warning" | "muted" | "cyan"]> = {
  loser: ["ควรหยุด", "danger"],
  fatigue: ["เริ่มล้า", "warning"],
  winner: ["🏆 ตัวเด่น", "success"],
  ok: ["ปกติ", "cyan"],
  wait: ["รอข้อมูล", "muted"],
  off: ["ไม่ได้วิ่ง", "muted"],
};
const FILTERS = [["all", "ทั้งหมด"], ["act", "ต้องจัดการ"], ["running", "กำลังวิ่ง"], ["off", "ไม่ได้วิ่ง"]] as const;
const RESULT_TH: Record<string, string> = { reach: "คนเห็น", messages: "แชท", leads: "ลีด", purchases: "ยอดซื้อ", link_clicks: "คลิก", engagement: "มีส่วนร่วม", video_views: "ยอดวิว", mixed: "ผลลัพธ์" };

interface Data { structure: StructureHealth; rows: MonitorRow[]; cachedAt: string; currency: string; days: number; automation: { enabled: boolean; mode: string; manageAds: boolean } }

export default function MonitorPage() {
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [fresh, setFresh] = useState(0);
  const [busy, setBusy] = useState("");
  const { data, error, loading, reload } = useFetch<Data>(`/api/monitor?days=${days}${fresh ? "&fresh=1" : ""}`, [days, fresh]);
  const cur = data?.currency || "THB";
  // เฝ้าดูสด: ดึงตัวเลขใหม่จาก Meta ทุก 5 นาทีขณะเปิดหน้านี้ค้างไว้ (ถี่กว่านี้ Meta ยังไม่อัปเดตตัวเลขและเปลืองโควตา)
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") setFresh((n) => n + 1); }, 5 * 60_000);
    return () => clearInterval(t);
  }, [live]);

  const setStatus = async (r: MonitorRow, status: "ACTIVE" | "PAUSED") => {
    if (!confirm(status === "PAUSED" ? `หยุดโฆษณา "${r.name}" ?` : `เปิดโฆษณา "${r.name}" อีกครั้ง? เงินจะเริ่มถูกใช้ต่อ`)) return;
    setBusy(r.id);
    try {
      await api(`/api/entities/${r.id}`, { method: "POST", json: { status, name: r.name, entityType: "ad" } });
      toast.success(status === "PAUSED" ? "หยุดโฆษณาแล้ว" : "เปิดโฆษณาแล้ว");
      reload();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };
  const decide = async (r: MonitorRow, decision: "approve" | "reject") => {
    setBusy(r.id);
    try {
      await api(`/api/automation/actions/${r.pendingActionId}`, { method: "POST", json: { decision } });
      toast.success(decision === "approve" ? "หยุดตามที่ AI เสนอแล้ว" : "ไม่ทำตามข้อเสนอ");
      reload();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };

  const rows = (data?.rows || []).filter((r) =>
    filter === "all" ? true : filter === "act" ? r.verdict === "loser" || r.verdict === "fatigue" || !!r.pendingActionId : filter === "running" ? r.status === "ACTIVE" : r.status !== "ACTIVE");
  const count = (v: MonitorRow["verdict"]) => data?.rows.filter((r) => r.verdict === v).length || 0;
  const auto = data?.automation;

  return (
    <div>
      <PageHeader title="มอนิเตอร์โฆษณา" description="ดูโฆษณาทุกชิ้นในที่เดียว ระบบตัดสินให้ว่าชิ้นไหนควรหยุด ชิ้นไหนควรต่อยอด และสั่งหยุดหรือเปิดได้จากหน้านี้">
        <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-36">
          <option value={3}>3 วันล่าสุด</option><option value={7}>7 วันล่าสุด</option><option value={14}>14 วันล่าสุด</option><option value={30}>30 วันล่าสุด</option>
        </Select>
        <Button variant={live ? "success" : "outline"} onClick={() => setLive((v) => !v)} title="ดึงตัวเลขใหม่ทุก 5 นาทีขณะเปิดหน้านี้">{live ? "● เฝ้าดูสดอยู่" : "เฝ้าดูสด"}</Button>
        <Button variant="outline" onClick={() => setFresh((n) => n + 1)} disabled={loading}><RefreshCw className={cn(loading && "animate-spin")} /> ดึงข้อมูลใหม่</Button>
      </PageHeader>

      {auto && (
        <div className={cn("mb-4 flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-sm", auto.enabled && auto.manageAds ? "border-emerald-400/30 bg-emerald-500/10" : "border-white/10 bg-white/5")}>
          <Bot className="h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            {auto.enabled && auto.manageAds
              ? auto.mode === "auto"
                ? "ระบบดูแลอัตโนมัติเปิดอยู่: ทุกวันจะตรวจโฆษณาทุกชิ้น และหยุดชิ้นที่แพ้ให้เอง (ไม่หยุดจนชุดโฆษณาว่าง)"
                : "ระบบดูแลอัตโนมัติเปิดอยู่ในโหมดรออนุมัติ: ทุกวันจะตรวจโฆษณาทุกชิ้น แล้วเสนอให้คุณกดยืนยันก่อนหยุด"
              : "ระบบดูแลอัตโนมัติยังปิดอยู่ ตอนนี้หน้านี้แสดงคำตัดสินให้ดู แต่ยังไม่ปรับอะไรเอง"}
          </div>
          <Link href="/automation"><Button size="sm" variant="outline">ตั้งค่าการดูแลอัตโนมัติ</Button></Link>
        </div>
      )}

      {data && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          {([["loser", "ควรหยุด"], ["fatigue", "เริ่มล้า"], ["winner", "ตัวเด่น"], ["ok", "ปกติ"], ["wait", "รอข้อมูล"]] as const).map(([k, label]) => (
            <div key={k} className="glass rounded-2xl p-4"><div className="text-2xl font-semibold">{count(k)}</div><div className="text-xs text-muted-foreground">{label}</div></div>
          ))}
        </div>
      )}

      {data?.structure && (
        <div className="glass mb-4 rounded-2xl p-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-semibold", data.structure.score >= 75 ? "bg-emerald-500/20 text-emerald-200" : data.structure.score >= 50 ? "bg-amber-500/20 text-amber-200" : "bg-red-500/20 text-red-200")}>{data.structure.score}</div>
            <div className="min-w-0 flex-1">
              <div className="font-medium">ความพร้อมของโครงสร้างต่อระบบ Andromeda ของ Meta</div>
              <div className="text-xs text-muted-foreground">ชุดโฆษณาที่วิ่ง {data.structure.stats.activeAdsets} ชุด · โฆษณา {data.structure.stats.activeAds} ชิ้น · เฉลี่ย {data.structure.stats.avgAdsPerAdset} ชิ้นต่อชุด · คะแนนเป็นแนวทางของระบบเรา ไม่ใช่ตัวเลขจาก Meta</div>
            </div>
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {data.structure.findings.map((f, i) => (
              <div key={i} className={cn("rounded-xl border px-3 py-2 text-xs", f.level === "good" ? "border-emerald-400/30 bg-emerald-500/10" : f.level === "bad" ? "border-red-400/30 bg-red-500/10" : "border-amber-400/30 bg-amber-500/10")}>
                <div className="font-medium">{f.title}</div>
                <div className="mt-0.5 text-muted-foreground">{f.detail}</div>
                <div className="mt-1">ควรทำ: {f.action}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className={cn("rounded-full border px-3 py-1 text-xs", filter === k ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-muted-foreground hover:bg-white/5")}>{label}</button>
        ))}
        {data && <span className="ml-auto text-xs text-muted-foreground">ข้อมูล ณ {new Date(data.cachedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</span>}
      </div>

      {error && <ErrorBox error={error} />}
      {loading && !data && <Loading text="กำลังดึงโฆษณาทุกชิ้น..." />}
      {data && !rows.length && <Empty text={data.rows.length ? "ไม่มีโฆษณาในตัวกรองนี้" : "ยังไม่มีโฆษณาในบัญชีนี้"} />}

      <div className="grid gap-3 xl:grid-cols-2">
        {rows.map((r) => {
          const [label, variant] = VERDICT[r.verdict];
          return (
            <div key={r.id} className={cn("glass rounded-2xl p-4 text-sm", r.verdict === "loser" && "border border-red-400/30", r.verdict === "winner" && "border border-emerald-400/30")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.campaignName || "-"}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant={variant}>{label}</Badge>
                  <span className="text-[11px] text-muted-foreground">{r.statusLabel}</span>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{r.reason}</p>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                <Stat label="ใช้จ่าย" value={fmtMoney(r.spend, cur)} />
                <Stat label={RESULT_TH[r.resultType] || "ผลลัพธ์"} value={r.results.toLocaleString("th-TH")} />
                <Stat label={r.resultType === "reach" ? "CTR" : "ต้นทุน/ผล"} value={r.resultType === "reach" ? `${r.ctr.toFixed(2)}%` : r.cpa ? fmtMoney(r.cpa, cur) : "-"} sub={r.resultType !== "reach" && r.trend !== null ? `${r.trend > 0 ? "▲ แพงขึ้น" : "▼ ถูกลง"} ${Math.abs(r.trend)}%` : undefined} bad={r.trend !== null && r.trend > 20} />
                <Stat label="เห็นซ้ำ" value={r.frequency ? `${r.frequency.toFixed(1)} ครั้ง` : "-"} bad={r.frequency >= 3.5} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {r.pendingActionId ? (
                  <>
                    <span className="text-xs text-amber-200">AI เสนอให้หยุดชิ้นนี้</span>
                    <Button size="sm" disabled={busy === r.id} onClick={() => decide(r, "approve")}><Check /> ยืนยันหยุด</Button>
                    <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decide(r, "reject")}><X /> ไม่หยุด</Button>
                  </>
                ) : r.status === "ACTIVE" ? (
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => setStatus(r, "PAUSED")}><Pause /> หยุดชิ้นนี้</Button>
                ) : r.status === "PAUSED" ? (
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => setStatus(r, "ACTIVE")}><Play /> เปิดอีกครั้ง</Button>
                ) : null}
                <a className="ml-auto text-xs text-muted-foreground underline" target="_blank" rel="noreferrer" href={`https://adsmanager.facebook.com/adsmanager/manage/ads?selected_ad_ids=${r.id}`}>เปิดใน Ads Manager</a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value, sub, bad }: { label: string; value: string; sub?: string; bad?: boolean }) {
  return (
    <div className="rounded-lg bg-white/5 p-2">
      <div className={cn("truncate text-sm font-semibold", bad && "text-amber-300")}>{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      {sub && <div className={cn("text-[10px]", bad ? "text-amber-300" : "text-muted-foreground")}>{sub}</div>}
    </div>
  );
}
