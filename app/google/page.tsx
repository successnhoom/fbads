"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Pause, Play, Plus, RefreshCw, Rocket, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui/misc";
import { PolicyPanel } from "@/components/policy-panel";
import { api, useFetch } from "@/lib/client";
import { cn, fmtMoney } from "@/lib/utils";
import { CALLOUT_MAX, DESC_MAX, G_OBJECTIVES, HEADLINE_MAX, planTexts, type GAdGroup, type GObjective, type GPlan, type GPlanRequest } from "@/lib/google/plan";
import { checkPolicy } from "@/lib/policy/rules";
import type { GBilling, GCampaign, GCustomer, SearchCampaignResult } from "@/lib/google/client";

interface Overview { customer: GCustomer; billing: GBilling; campaigns: GCampaign[]; range: string }
const STATUS_TH: Record<string, [string, "success" | "muted"]> = { ENABLED: ["กำลังวิ่ง", "success"], PAUSED: ["หยุดอยู่", "muted"] };
const MATCH_TH = { EXACT: "ตรงตัว", PHRASE: "วลี", BROAD: "กว้าง" } as const;

export default function GooglePage() {
  const [range, setRange] = useState("LAST_7_DAYS");
  const { data, error, loading, reload } = useFetch<Overview>(`/api/google?range=${range}`, [range]);
  const cur = data?.customer.currency || "THB";
  const [form, setForm] = useState({ product: "", details: "", finalUrl: "", objective: "traffic" as GObjective, dailyBudget: "100", maxCpc: "", locations: "" });
  const [planning, setPlanning] = useState(false);
  const [planErr, setPlanErr] = useState("");
  const [res, setRes] = useState<{ plan: GPlan; request: GPlanRequest } | null>(null);
  const [launching, setLaunching] = useState(false);
  const [done, setDone] = useState<SearchCampaignResult | null>(null);
  const [busy, setBusy] = useState("");
  const planRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);

  const urlOk = /^https:\/\/\S+\.\S+/.test(form.finalUrl.trim());
  const missing = form.product.trim().length < 2 ? "พิมพ์ชื่อสินค้าก่อน" : !urlOk ? "ใส่ลิงก์หน้าปลายทาง (ขึ้นต้นด้วย https://)" : !(Number(form.dailyBudget) > 0) ? "ใส่งบต่อวัน" : "";

  const plan = async () => {
    setPlanning(true); setPlanErr(""); setRes(null); setDone(null); setTab(0);
    try {
      const r = await api<{ plan: GPlan; request: GPlanRequest }>("/api/google/plan", { method: "POST", json: {
        product: form.product, details: form.details, finalUrl: form.finalUrl.trim(), objective: form.objective, dailyBudget: Number(form.dailyBudget),
        maxCpc: (form.objective === "manual" || form.objective === "awareness") && Number(form.maxCpc) > 0 ? Number(form.maxCpc) : undefined,
        locations: form.locations.split(",").map((s) => s.trim()).filter(Boolean),
      } });
      setRes(r);
      setTimeout(() => planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (e) { setPlanErr((e as Error).message); } finally { setPlanning(false); }
  };

  const edit = (patch: Partial<GPlan>) => setRes((r) => (r ? { ...r, plan: { ...r.plan, ...patch } } : r));
  const p = res?.plan;
  const g = p?.adGroups[Math.min(tab, p.adGroups.length - 1)];
  const editGroup = (patch: Partial<GAdGroup>) => p && g && edit({ adGroups: p.adGroups.map((x) => (x === g ? { ...x, ...patch } : x)) });
  const policy = p ? checkPolicy(planTexts(p).join("\n")) : null;
  const groupIssue = (x: GAdGroup) =>
    x.headlines.some((h) => h.length > HEADLINE_MAX) || x.descriptions.some((d) => d.length > DESC_MAX) ? "มีข้อความยาวเกินกำหนด"
      : x.headlines.filter((h) => h.trim()).length < 3 ? "ต้องมีพาดหัวอย่างน้อย 3 แบบ"
      : x.descriptions.filter((d) => d.trim()).length < 2 ? "ต้องมีคำอธิบายอย่างน้อย 2 แบบ"
      : !x.keywords.length ? "ต้องมีคีย์เวิร์ดอย่างน้อย 1 คำ" : "";
  const bad = p?.adGroups.find((x) => groupIssue(x));
  const blocker = !p ? "" : policy?.verdict === "block" ? "ข้อความผิดกฎโฆษณา" : bad ? `กลุ่ม "${bad.name}": ${groupIssue(bad)}` : p.callouts.some((c) => c.length > CALLOUT_MAX) ? "ข้อความเสริมยาวเกินกำหนด" : "";

  const launch = async (status: "PAUSED" | "ENABLED") => {
    if (!res || blocker) return;
    const msg = status === "ENABLED"
      ? `เปิดโฆษณา Google ทันที? งบ ${fmtMoney(res.request.dailyBudget, cur)} ต่อวัน ไม่มีวันสิ้นสุดจนกว่าจะกดหยุด เงินจะเริ่มถูกใช้เมื่อ Google อนุมัติ`
      : "สร้างโฆษณาในสถานะหยุด? ยังไม่เสียเงิน ตรวจแล้วค่อยกดเปิดได้";
    if (!confirm(msg)) return;
    setLaunching(true);
    try {
      const clean = { ...res.plan, adGroups: res.plan.adGroups.map((x) => ({ ...x, headlines: x.headlines.filter((h) => h.trim()), descriptions: x.descriptions.filter((d) => d.trim()) })), callouts: res.plan.callouts.filter((c) => c.trim()), policy: undefined, page: undefined };
      const r = await api<SearchCampaignResult>("/api/google/launch", { method: "POST", json: { request: res.request, plan: clean, status } });
      setDone(r);
      toast.success(status === "ENABLED" ? "สร้างและเปิดโฆษณาแล้ว" : "สร้างโฆษณาแล้ว (ยังหยุดอยู่)");
      reload();
    } catch (e) { toast.error((e as Error).message); setPlanErr((e as Error).message); } finally { setLaunching(false); }
  };

  const setStatus = async (c: GCampaign, status: "ENABLED" | "PAUSED") => {
    if (!confirm(status === "PAUSED" ? `หยุดแคมเปญ "${c.name}" ?` : `เปิดแคมเปญ "${c.name}" ? งบ ${fmtMoney(c.dailyBudget, cur)} ต่อวัน เงินจะเริ่มถูกใช้`)) return;
    setBusy(c.id);
    try { await api(`/api/google/campaigns/${c.id}`, { method: "POST", json: { status } }); toast.success(status === "PAUSED" ? "หยุดแล้ว" : "เปิดแล้ว"); reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };
  const setBudget = async (c: GCampaign) => {
    const v = Number(prompt(`งบต่อวันใหม่ของ "${c.name}" (ปัจจุบัน ${c.dailyBudget})`, String(c.dailyBudget)));
    if (!(v > 0) || v === c.dailyBudget) return;
    setBusy(c.id);
    try { await api(`/api/google/campaigns/${c.id}`, { method: "POST", json: { dailyBudget: v } }); toast.success("ปรับงบแล้ว"); reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };

  return (
    <div>
      <PageHeader title="Google Ads" description="สร้างโฆษณาบนหน้าค้นหาของ Google ให้ AI เลือกคำค้นจากข้อมูลจริงของ Google และเขียนข้อความโฆษณาให้">
        <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-36">
          <option value="TODAY">วันนี้</option><option value="LAST_7_DAYS">7 วันล่าสุด</option><option value="LAST_30_DAYS">30 วันล่าสุด</option>
        </Select>
        <Button variant="outline" onClick={reload} disabled={loading}><RefreshCw className={cn(loading && "animate-spin")} /> ดึงข้อมูลใหม่</Button>
      </PageHeader>

      {error && <ErrorBox error={error} />}
      {loading && !data && <Loading text="กำลังเชื่อมต่อ Google Ads..." />}
      {data && (
        <div className={cn("mb-4 rounded-2xl border p-4 text-sm", data.billing.ok ? "border-white/10 bg-white/5" : "border-amber-400/40 bg-amber-500/10")} data-billing={data.billing.ok ? "ok" : "blocked"}>
          <b>บัญชี:</b> {data.customer.name} ({data.customer.id}) · {data.billing.ok ? data.billing.note : `⚠️ ${data.billing.note}`}
        </div>
      )}

      {data && (
        <div className="mb-6">
          <div className="mb-2 text-sm font-medium">แคมเปญ ({data.campaigns.length})</div>
          {!data.campaigns.length && <Empty text="ยังไม่มีแคมเปญ Google Ads สร้างแคมเปญแรกได้จากแบบฟอร์มด้านล่าง" />}
          <div className="grid gap-3 xl:grid-cols-2">
            {data.campaigns.map((c) => {
              const [label, variant] = STATUS_TH[c.status] || [c.status, "muted"];
              return (
                <div key={c.id} className="glass rounded-2xl p-4 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="truncate font-medium">{c.name}</div><div className="text-xs text-muted-foreground">{c.type} · งบ {fmtMoney(c.dailyBudget, cur)} ต่อวัน</div></div>
                    <Badge variant={variant}>{label}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                    {[["ใช้จ่าย", fmtMoney(c.cost, cur)], ["คลิก", c.clicks.toLocaleString("th-TH")], ["ต้นทุน/คลิก", c.cpc ? fmtMoney(c.cpc, cur) : "-"], ["Conversion", c.conversions.toLocaleString("th-TH")]].map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-white/5 px-2 py-2"><div className="font-semibold">{v}</div><div className="text-[11px] text-muted-foreground">{l}</div></div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {c.status === "ENABLED"
                      ? <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => setStatus(c, "PAUSED")}><Pause /> หยุด</Button>
                      : <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => setStatus(c, "ENABLED")}><Play /> เปิด</Button>}
                    <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => setBudget(c)}>ปรับงบ</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass space-y-3 rounded-2xl p-4">
          <div className="text-sm font-medium">1. บอกสิ่งที่จะโฆษณา</div>
          <Field label="สินค้าหรือบริการ *"><Input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} placeholder="เช่น ไฟฉายจิ๋วพกพา" /></Field>
          <Field label="จุดขาย ราคา โปรโมชัน (AI จะใช้เฉพาะข้อมูลที่ให้ ไม่แต่งเอง)"><Textarea rows={3} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="เช่น ชาร์จ USB, กันน้ำ, ราคา 199 บาท, ส่งฟรี" /></Field>
          <Field label="ลิงก์หน้าปลายทาง *"><Input value={form.finalUrl} onChange={(e) => setForm({ ...form, finalUrl: e.target.value })} placeholder="https://... (ใช้ลิงก์หน้าคั่นของเราได้)" /></Field>
          <Field label="วัตถุประสงค์ของแคมเปญ">
            <Select value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value as GObjective })}>
              {(Object.keys(G_OBJECTIVES) as GObjective[]).map((k) => <option key={k} value={k}>{G_OBJECTIVES[k].label}</option>)}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">{G_OBJECTIVES[form.objective].desc}</p>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`งบต่อวัน (${cur})`}><Input type="number" min={1} value={form.dailyBudget} onChange={(e) => setForm({ ...form, dailyBudget: e.target.value })} /></Field>
            {(form.objective === "manual" || form.objective === "awareness") && <Field label={form.objective === "awareness" ? "เพดานราคาต่อคลิก" : "ราคาสูงสุดต่อคลิก"}><Input type="number" min={0.1} step={0.1} value={form.maxCpc} onChange={(e) => setForm({ ...form, maxCpc: e.target.value })} /></Field>}
          </div>
          <Field label="พื้นที่ (เว้นว่าง = ทั้งประเทศไทย)"><Input value={form.locations} onChange={(e) => setForm({ ...form, locations: e.target.value })} placeholder="เช่น Chiang Mai, Bangkok (คั่นด้วยจุลภาค)" /></Field>
          <Button className="w-full" onClick={plan} disabled={planning || !!missing}><Sparkles /> {planning ? "AI กำลังวางแผน... (ไม่เกิน 1 นาที)" : "ให้ AI วางแผนโฆษณา"}</Button>
          {missing && <p className="text-xs text-amber-200">{missing}</p>}
          {planErr && <ErrorBox error={planErr} />}
        </div>

        <div ref={planRef}>
          {!p && <div className="glass rounded-2xl p-6 text-sm text-muted-foreground">แผนจะแสดงตรงนี้: คำค้นที่จะซื้อ ข้อความโฆษณา และสิ่งที่ควรคาดหวัง แก้ไขได้ทุกช่องก่อนสร้าง</div>}
          {p && res && (
            <div className="glass space-y-3 rounded-2xl p-4 text-sm">
              <div className="flex items-center gap-2 text-xs text-violet-300"><Sparkles className="h-3.5 w-3.5" /> 2. แผนที่ {p.byAI ? "AI" : "ระบบ"} แนะนำ (แก้ได้)</div>
              <Input value={p.campaignName} onChange={(e) => edit({ campaignName: e.target.value })} />
              <p className="text-xs text-muted-foreground">{p.why}</p>

              {p.page?.title && <div className="rounded-xl bg-white/5 px-3 py-2 text-xs text-muted-foreground">หน้าปลายทางที่อ่านได้: {p.page.title}</div>}

              <div className="flex flex-wrap items-center gap-1.5" data-groups>
                {p.adGroups.map((x, i) => (
                  <span key={i} className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs", x === g ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-muted-foreground", groupIssue(x) && "border-red-400/60")}>
                    <button onClick={() => setTab(i)}>กลุ่ม {i + 1}: {x.name}</button>
                    {p.adGroups.length > 1 && <button aria-label="ลบกลุ่ม" onClick={() => { if (confirm(`ลบกลุ่ม "${x.name}" ?`)) { edit({ adGroups: p.adGroups.filter((_, j) => j !== i) }); setTab(0); } }}><X className="h-3 w-3" /></button>}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">แต่ละกลุ่มคือหนึ่งเจตนาค้นหา คีย์เวิร์ดกับข้อความในกลุ่มเดียวกันพูดเรื่องเดียวกัน Google จึงให้คะแนนความเกี่ยวข้องสูงขึ้น</p>

              {g && (
                <>
                  <div>
                    <div className="mb-1 text-xs font-medium">คีย์เวิร์ด ({g.keywords.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.keywords.map((k, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-xs">
                          {k.text} <span className="text-muted-foreground">· {MATCH_TH[k.matchType]}{k.searches ? ` · ${k.searches.toLocaleString("th-TH")}/เดือน` : ""}</span>
                          <button aria-label="ลบ" onClick={() => editGroup({ keywords: g.keywords.filter((_, j) => j !== i) })}><X className="h-3 w-3" /></button>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white p-3 text-black" data-preview>
                    <div className="text-[11px] text-gray-600"><b>สปอนเซอร์</b> · {(() => { try { return new URL(res.request.finalUrl).hostname; } catch { return ""; } })()}{p.path1 ? `/${p.path1}` : ""}{p.path2 ? `/${p.path2}` : ""}</div>
                    <div className="text-base leading-snug text-blue-800">{g.headlines.filter((h) => h.trim()).slice(0, 3).join(" | ")}</div>
                    <div className="text-xs text-gray-700">{g.descriptions.filter((d) => d.trim()).slice(0, 2).join(" ")}</div>
                    {!!p.callouts.filter((c) => c.trim()).length && <div className="mt-0.5 text-xs text-gray-700">{p.callouts.filter((c) => c.trim()).slice(0, 4).join(" · ")}</div>}
                  </div>
                  <p className="text-[11px] text-muted-foreground">ตัวอย่างหนึ่งแบบ Google จะสลับพาดหัวและคำอธิบายเองเพื่อหาชุดที่ได้ผลที่สุด</p>

                  <TextList label="พาดหัว" max={HEADLINE_MAX} limit={15} items={g.headlines} onChange={(headlines) => editGroup({ headlines })} />
                  <TextList label="คำอธิบาย" max={DESC_MAX} limit={4} items={g.descriptions} onChange={(descriptions) => editGroup({ descriptions })} />
                </>
              )}

              <TextList label="ข้อความเสริมใต้โฆษณา (ใช้กับทุกกลุ่ม ใส่เฉพาะเรื่องจริง เช่น ส่งฟรี)" max={CALLOUT_MAX} limit={6} items={p.callouts} onChange={(callouts) => edit({ callouts })} />
              {!!p.negatives.length && <div className="text-xs text-muted-foreground">คำกันออก: {p.negatives.join(", ")}</div>}

              <div className="text-xs"><b>คาดหวัง:</b> {p.expectation}</div>
              {p.warnings.map((w, i) => <div key={i} className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">⚠️ {w}</div>)}
              {data && !data.billing.ok && <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">⚠️ {data.billing.note}</div>}
              {policy && <PolicyPanel policy={policy} compact />}

              {done ? (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs" data-done>
                  ✅ สร้างแล้ว สถานะ {done.status === "ENABLED" ? "เปิด (รอ Google ตรวจ)" : "หยุดอยู่"} · แคมเปญ {done.campaignId} · {done.adGroupIds.length} กลุ่ม · คีย์เวิร์ด {done.keywordsCreated} คำ
                  {done.warnings.map((w, i) => <div key={i} className="mt-1 text-amber-100">⚠️ {w}</div>)}
                </div>
              ) : (
                <div className="space-y-2">
                  <Button className="w-full" disabled={launching || !!blocker} onClick={() => launch("PAUSED")}><Rocket /> {launching ? "กำลังสร้างใน Google Ads..." : "สร้างโฆษณา (หยุดไว้ก่อน ตรวจแล้วค่อยเปิด)"}</Button>
                  <Button className="w-full" variant="success" disabled={launching || !!blocker} onClick={() => launch("ENABLED")}>สร้างและเปิดทันที</Button>
                  {blocker && <p className="text-xs text-amber-200">ยังสร้างไม่ได้: {blocker}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TextList({ label, max, limit, items, onChange }: { label: string; max: number; limit: number; items: string[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs font-medium">{label} ({items.length}/{limit}) · ไม่เกิน {max} ตัวอักษร
        {items.length < limit && <button className="inline-flex items-center gap-1 text-violet-300" onClick={() => onChange([...items, ""])}><Plus className="h-3 w-3" /> เพิ่ม</button>}
      </div>
      <div className="space-y-1.5">
        {items.map((t, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={t} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} className={cn(t.length > max && "border-red-400")} />
            <span className={cn("w-12 shrink-0 text-right text-[11px]", t.length > max ? "text-red-300" : "text-muted-foreground")}>{t.length}/{max}</span>
            <button aria-label="ลบ" onClick={() => onChange(items.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5 text-muted-foreground" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
