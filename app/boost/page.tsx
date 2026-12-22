"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Heart, MessageCircle, Rocket, Share2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui/misc";
import { api, useFetch, type AccountInfo } from "@/lib/client";
import { cn, fmtMoney } from "@/lib/utils";
import { STRATEGIES, type BoostLaunchResult, type BoostPlan, type BoostRequest, type StrategyKey } from "@/lib/ai/boost";
import type { PagePost } from "@/lib/meta/types";
import { rankPosts } from "@/lib/boost-score";
import { PolicyPanel } from "@/components/policy-panel";

const GOAL_EXAMPLES = ["อยากให้คนทักแชทมาสั่งซื้อ", "อยากให้คนในเชียงใหม่รู้จักร้าน", "อยากได้ยอดไลก์และแชร์เยอะ ๆ", "อยากให้คนดูคลิปนี้"];

export default function BoostPage() {
  const { data: accounts } = useFetch<AccountInfo[]>("/api/accounts");
  const active = accounts?.find((a) => a.isActive) || accounts?.[0];
  const { data: meta } = useFetch<{ pages: Array<{ id: string; name: string }>; pixels?: Array<{ id: string; name: string }> }>(active ? `/api/accounts/meta?accountId=${active.id}` : null, [active?.id]);
  const [pageId, setPageId] = useState("");
  useEffect(() => { if (!pageId) setPageId(active?.pageId || meta?.pages?.[0]?.id || ""); }, [active?.pageId, meta, pageId]);
  const { data: postData, error: postErr, loading: postLoading } = useFetch<{ posts: PagePost[] }>(pageId ? `/api/boost/posts?pageId=${pageId}` : null, [pageId]);

  const [post, setPost] = useState<PagePost | null>(null);
  const [form, setForm] = useState({ dailyBudget: "100", days: "7", goal: "", linkUrl: "", strategy: "auto" as "auto" | StrategyKey, pixelId: "" });
  const [planning, setPlanning] = useState(false);
  const [planErr, setPlanErr] = useState("");
  const planRef = useRef<HTMLDivElement>(null);
  const [launching, setLaunching] = useState(false);
  const [result, setResult] = useState<{ plan: BoostPlan; request: BoostRequest } | null>(null);
  const [done, setDone] = useState<BoostLaunchResult | null>(null);
  const cur = active?.currency || "THB";
  useEffect(() => { setPost(null); setResult(null); setDone(null); }, [pageId]);

  const plan = async () => {
    if (!post) return;
    setPlanning(true); setResult(null); setDone(null); setPlanErr("");
    try {
      const r = await api<{ plan: BoostPlan; request: BoostRequest }>("/api/boost/plan", {
        method: "POST",
        json: {
          postId: post.id, pageId: post.pageId, postMessage: post.message, postType: post.type,
          engagement: { likes: post.likes, comments: post.comments, shares: post.shares },
          organicNote: ranked.find((x) => x.id === post.id)?.reason,
          dailyBudget: Number(form.dailyBudget), days: Number(form.days), goal: form.goal, linkUrl: form.linkUrl, strategy: form.strategy, pixelId: chosen?.needs === "pixel" ? pixelId : "",
        },
      });
      setResult(r);
      setTimeout(() => planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (e) { setPlanErr((e as Error).message); toast.error((e as Error).message); } finally { setPlanning(false); }
  };

  const launch = async (status: "PAUSED" | "ACTIVE") => {
    if (!result) return;
    const total = result.request.dailyBudget * result.request.days;
    const msg = status === "ACTIVE"
      ? `เปิดโฆษณาทันที? งบ ${fmtMoney(result.request.dailyBudget, cur)}/วัน ${result.request.days} วัน รวมสูงสุดประมาณ ${fmtMoney(total, cur)} เงินจะเริ่มถูกใช้หลัง Meta อนุมัติ`
      : "สร้างโฆษณาในสถานะหยุด? ยังไม่เสียเงิน คุณเข้าไปตรวจแล้วกดเปิดเองได้";
    if (!confirm(msg)) return;
    setLaunching(true);
    try {
      const r = await api<BoostLaunchResult>("/api/boost/launch", { method: "POST", json: { ...result, status } });
      setDone(r);
      toast.success(status === "ACTIVE" ? "สร้างและเปิดโฆษณาแล้ว" : "สร้างโฆษณาแล้ว (ยังหยุดอยู่)");
    } catch (e) { toast.error((e as Error).message); } finally { setLaunching(false); }
  };

  const chosen = form.strategy === "auto" ? null : (STRATEGIES[form.strategy] as { label: string; desc: string; group: string; needs?: "link" | "video" | "pixel" });
  const pixels = (meta?.pixels || []).filter((p) => /^\d{5,20}$/.test(p.id));
  const pixelId = form.pixelId || pixels.find((p) => /shopee|affiliate/i.test(p.name))?.id || pixels[0]?.id || "";
  const isVideo = (post?.type || "").toLowerCase().includes("video");
  const missing = !chosen ? (form.goal.trim().length < 2 ? "พิมพ์สิ่งที่อยากได้ก่อน" : "")
    : (chosen.needs === "link" || chosen.needs === "pixel") && !/^https:\/\/\S+\.\S+/.test(form.linkUrl.trim()) ? "ใส่ลิงก์เว็บไซต์ก่อน (ขึ้นต้นด้วย https://)"
    : chosen.needs === "pixel" && !pixelId ? "ไม่พบพิกเซลในบัญชีนี้"
    : chosen.needs === "video" && post && !isVideo ? "โพสต์นี้ไม่ใช่วิดีโอ เลือกจุดประสงค์อื่นหรือโพสต์วิดีโอ" : "";
  const groups = Array.from(new Set(Object.values(STRATEGIES).map((x) => x.group)));
  const ranked = rankPosts(postData?.posts || []);
  const st = result ? STRATEGIES[result.plan.strategy] : null;
  const tg = result?.plan.targeting as { age_min?: number; age_max?: number; genders?: number[]; geo_locations?: { countries?: string[] } } | undefined;

  return (
    <div>
      <PageHeader title="ยิงแอดจากโพสต์" description="เลือกโพสต์ ใส่งบ เลือกจุดประสงค์เองหรือให้ AI เลือก แล้ว AI จะหากลุ่มเป้าหมายให้">
        {!!meta?.pages?.length && (
          <Select value={pageId} onChange={(e) => setPageId(e.target.value)} className="w-64">
            {meta.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* 1. เลือกโพสต์ */}
        <div className="lg:col-span-3">
          <h3 className="mb-2 font-semibold">1. เลือกโพสต์ <span className="text-xs font-normal text-muted-foreground">(โพสต์ 90 วันล่าสุด เรียงจากผลตอบรับดีที่สุด)</span></h3>
          {postErr && <ErrorBox error={postErr} />}
          {postLoading && <Loading text="กำลังดึงโพสต์ของเพจ..." />}
          {postData && !postData.posts.length && <Empty text="ไม่พบโพสต์ใน 90 วันล่าสุดของเพจนี้ ลองเลือกเพจอื่นที่มุมขวาบน" />}
          <div className="grid gap-3 sm:grid-cols-2">
            {ranked.map((p) => (
              <button key={p.id} onClick={() => { setPost(p); setResult(null); setDone(null); }}
                className={cn("glass rounded-2xl p-3 text-left transition hover:bg-white/5", post?.id === p.id && "glow-violet")}>
                {p.picture && <img src={p.picture} alt="" className="mb-2 h-36 w-full rounded-xl object-cover" />}
                {p.tier === "top" && <div className="mb-2"><Badge variant="success">🔥 แนะนำให้ยิงโพสต์นี้</Badge></div>}
                {p.tier === "good" && <div className="mb-2"><Badge variant="cyan">ผลตอบรับดี</Badge></div>}
                {p.tier === "weak" && <div className="mb-2"><Badge variant="muted">ผลตอบรับน้อย</Badge></div>}
                <p className="line-clamp-3 text-sm">{p.message || <span className="text-muted-foreground">(โพสต์ไม่มีข้อความ)</span>}</p>
                <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Heart className="h-3 w-3" />{p.likes}</span>
                  <span className="flex items-center gap-1"><MessageCircle className="h-3 w-3" />{p.comments}</span>
                  <span className="flex items-center gap-1"><Share2 className="h-3 w-3" />{p.shares}</span>
                  {p.type && <Badge variant="muted">{p.type}</Badge>}
                  {p.createdTime && <span className="ml-auto">{new Date(p.createdTime).toLocaleDateString("th-TH")}</span>}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{p.reason}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 2-3. งบ + เป้าหมาย + แผน */}
        <div className="space-y-4 lg:col-span-2">
          <div className="glass rounded-2xl p-5">
            <h3 className="mb-3 font-semibold">2. งบและจุดประสงค์</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label={`งบต่อวัน (${cur})`}><Input type="number" min={40} value={form.dailyBudget} onChange={(e) => setForm({ ...form, dailyBudget: e.target.value })} /></Field>
                <Field label="จำนวนวัน"><Input type="number" min={1} max={90} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></Field>
              </div>
              <p className="text-xs text-muted-foreground">รวมสูงสุดประมาณ {fmtMoney((Number(form.dailyBudget) || 0) * (Number(form.days) || 0), cur)}</p>
              <Field label="จุดประสงค์ของโฆษณา" hint={chosen ? chosen.desc : "AI จะเลือกจุดประสงค์ที่เหมาะที่สุดจากสิ่งที่คุณพิมพ์ด้านล่าง"}>
                <Select value={form.strategy} onChange={(e) => { setForm({ ...form, strategy: e.target.value as "auto" | StrategyKey }); setResult(null); setDone(null); }}>
                  <option value="auto">✨ ให้ AI เลือกให้</option>
                  {groups.map((g) => (
                    <optgroup key={g} label={g}>
                      {(Object.keys(STRATEGIES) as StrategyKey[]).filter((k) => STRATEGIES[k].group === g).map((k) => <option key={k} value={k}>{STRATEGIES[k].label}</option>)}
                    </optgroup>
                  ))}
                </Select>
              </Field>
              <Field label={chosen ? "บอก AI เพิ่มเติม (ไม่บังคับ)" : "อยากได้อะไรจากการยิงครั้งนี้"} hint={chosen ? "เช่น ลูกค้าเป็นใคร ขายอะไร AI จะใช้เลือกกลุ่มเป้าหมาย" : undefined}>
                <Textarea value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="พิมพ์เป็นภาษาคนได้เลย เช่น อยากให้คนทักแชทมาสั่งซื้อ" />
              </Field>
              {!chosen && (
                <div className="flex flex-wrap gap-1">
                  {GOAL_EXAMPLES.map((g) => <button key={g} onClick={() => setForm({ ...form, goal: g })} className="rounded-full border border-white/10 px-2 py-1 text-xs text-muted-foreground hover:bg-white/10">{g}</button>)}
                </div>
              )}
              {(!chosen || chosen.needs === "link" || chosen.needs === "pixel") && (
                <Field label={chosen ? "ลิงก์เว็บไซต์" : "ลิงก์เว็บไซต์ (ไม่บังคับ)"} hint={chosen?.needs === "pixel" ? "ใช้ลิงก์จากเมนู หน้าคั่น Shopee ที่ใส่พิกเซลตัวเดียวกัน" : chosen ? "ลิงก์ที่จะพาคนไปเมื่อกดโฆษณา" : "ใส่เฉพาะถ้าอยากให้คนคลิกไปเว็บ"}>
                  <Input value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="https://..." />
                </Field>
              )}
              {chosen?.needs === "pixel" && !!pixels.length && (
                <Field label="พิกเซลที่ใช้วัดผล" hint="พิกเซลใหม่ที่ยังไม่มีข้อมูล ระบบของ Meta จะใช้เวลาเรียนรู้นานกว่าปกติ">
                  <Select value={pixelId} onChange={(e) => setForm({ ...form, pixelId: e.target.value })}>
                    {pixels.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                  </Select>
                </Field>
              )}
              {post && missing && <p className="text-xs text-amber-300">{missing}</p>}
              <Button className="w-full bg-gradient-to-r from-violet-600 to-fuchsia-600" disabled={planning || !post || !!missing || !(Number(form.dailyBudget) > 0)} onClick={plan}>
                <Sparkles /> {planning ? "AI กำลังคิด..." : !post ? "เลือกโพสต์ทางซ้ายก่อน" : chosen ? "ให้ AI หากลุ่มเป้าหมาย" : "ให้ AI วางแผนการยิง"}
              </Button>
              {planErr && <ErrorBox error={planErr} />}
            </div>
          </div>

          {result && st && (
            <div ref={planRef} className="glass-strong scroll-mt-20 rounded-3xl p-5">
              <div className="mb-1 flex items-center gap-2 text-xs text-violet-300"><Sparkles className="h-3.5 w-3.5" /> 3. แผนที่ {result.plan.byAI ? "AI" : "ระบบ"} แนะนำ</div>
              <h3 className="text-lg font-semibold">{st.label}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{result.plan.why}</p>
              <div className="mt-3 space-y-2 text-sm">
                <div><b>กลุ่มเป้าหมาย:</b> {result.plan.audienceSummary}</div>
                <div className="flex flex-wrap gap-1">
                  <Badge variant="cyan">{tg?.geo_locations?.countries?.join(", ")}</Badge>
                  <Badge variant="cyan">อายุ {tg?.age_min}-{tg?.age_max}</Badge>
                  <Badge variant="cyan">{tg?.genders ? (tg.genders[0] === 1 ? "ชาย" : "หญิง") : "ทุกเพศ"}</Badge>
                  {result.plan.interests.map((i) => <Badge key={i.id} variant="purple">{i.name}</Badge>)}
                  {!result.plan.interests.length && <Badge variant="warning">เป้ากว้าง ให้ Meta หาคนเอง</Badge>}
                </div>
                <div><b>งบ:</b> {fmtMoney(result.request.dailyBudget, cur)}/วัน × {result.request.days} วัน</div>
                <div><b>คาดหวัง:</b> {result.plan.expectation}</div>
                {result.plan.warnings.map((w, i) => <div key={i} className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">⚠️ {w}</div>)}
                {result.plan.policy && <PolicyPanel policy={result.plan.policy} compact />}
              </div>
              {result.plan.policy?.verdict === "block" ? (
                <div className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-xs">ระบบไม่สร้างโฆษณานี้ให้ เพราะผิดกฎโฆษณาชัดเจนและเสี่ยงโดนปิดบัญชี เลือกโพสต์อื่น หรือแก้โพสต์ตามคำแนะนำด้านบนก่อน</div>
              ) : !done ? (
                <div className="mt-4 space-y-2">
                  <Button className="w-full" disabled={launching} onClick={() => launch("PAUSED")}><Rocket /> {launching ? "กำลังสร้างใน Meta..." : "สร้างโฆษณา (หยุดไว้ก่อน ตรวจแล้วค่อยเปิด)"}</Button>
                  <Button className="w-full" variant="success" disabled={launching} onClick={() => launch("ACTIVE")}>สร้างและเปิดยิงทันที</Button>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs">
                  ✅ สร้างแล้ว สถานะ {done.status === "ACTIVE" ? "เปิดยิง (รอ Meta อนุมัติ)" : "หยุดอยู่"} · Campaign {done.campaignId}
                  <div className="mt-1"><a className="underline" target="_blank" rel="noreferrer" href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?selected_campaign_ids=${done.campaignId}`}>เปิดดูใน Ads Manager</a> · <a className="underline" href="/">กลับแดชบอร์ด</a></div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
