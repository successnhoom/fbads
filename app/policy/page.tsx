"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/input";
import { ErrorBox, PageHeader } from "@/components/ui/misc";
import { PolicyPanel } from "@/components/policy-panel";
import { api } from "@/lib/client";
import { RULES_REVIEWED, VERTICALS, type VerticalKey } from "@/lib/policy/rules";
import type { PolicyReview } from "@/lib/ai/policy";

const RISK_TH = { low: "ต่ำ", medium: "ปานกลาง", high: "สูง" } as const;

export default function PolicyPage() {
  const [text, setText] = useState("");
  const [vertical, setVertical] = useState<"auto" | VerticalKey>("auto");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<PolicyReview | null>(null);

  const run = async () => {
    setBusy(true); setErr(""); setRes(null);
    try {
      setRes(await api<PolicyReview>("/api/policy", { method: "POST", json: { text, vertical } }));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="ตรวจกฎโฆษณา" description="วางข้อความโฆษณาก่อนยิง ระบบจะบอกว่าจุดไหนเสี่ยงโดน Meta ปฏิเสธหรือผิดกฎหมายโฆษณาไทย พร้อมฉบับแก้ที่ถูกกฎ" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass space-y-3 rounded-2xl p-4">
          <Field label="ประเภทธุรกิจ">
            <Select value={vertical} onChange={(e) => setVertical(e.target.value as "auto" | VerticalKey)}>
              <option value="auto">ให้ระบบดูจากข้อความ</option>
              {(Object.keys(VERTICALS) as VerticalKey[]).map((k) => <option key={k} value={k}>{VERTICALS[k].label}</option>)}
            </Select>
          </Field>
          <Field label="ข้อความโฆษณา">
            <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="วางแคปชันหรือข้อความโฆษณาที่จะใช้" />
          </Field>
          <Button className="w-full" onClick={run} disabled={busy || text.trim().length < 3}><ShieldCheck /> {busy ? "กำลังตรวจ... (ไม่เกิน 1 นาที)" : "ตรวจกฎ"}</Button>
          <p className="text-xs text-muted-foreground">
            ระบบนี้ช่วยให้โฆษณาถูกกฎเท่านั้น ไม่ช่วยพรางคำหรือเลี่ยงการตรวจของ Meta และไม่การันตีว่า Meta จะอนุมัติ กฎชุดนี้ทบทวนล่าสุด {RULES_REVIEWED} และเป็นการคัดกรองเบื้องต้น ไม่ใช่คำปรึกษากฎหมาย
          </p>
        </div>
        <div className="space-y-3">
          {err && <ErrorBox error={err} />}
          {res && <PolicyPanel policy={res} />}
          {res?.aiError && <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs">AI ตรวจเชิงลึกไม่สำเร็จ ({res.aiError}) ผลด้านบนมาจากกฎคงที่ของระบบ</div>}
          {res?.ai && (
            <div className="glass space-y-3 rounded-2xl p-4 text-sm">
              <div className="font-medium">AI ตรวจเชิงลึก · โอกาสโดนปฏิเสธ: {RISK_TH[res.ai.risk]}</div>
              <p className="text-xs text-muted-foreground">{res.ai.note}</p>
              {res.ai.issues.map((x, i) => (
                <div key={i} className="rounded-lg bg-black/20 p-2 text-xs">
                  <div className="font-medium">"{x.quote}"</div>
                  <div className="text-muted-foreground">{x.why}</div>
                  <div>วิธีแก้: {x.fix}</div>
                </div>
              ))}
              {res.ai.rewrite && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">ฉบับแก้ที่ถูกกฎ
                    <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(res.ai!.rewrite); toast.success("คัดลอกแล้ว"); }}><Copy /> คัดลอก</Button>
                  </div>
                  <div className="whitespace-pre-wrap rounded-xl bg-black/20 p-3 text-sm">{res.ai.rewrite}</div>
                </div>
              )}
            </div>
          )}
          {!res && !err && <div className="glass rounded-2xl p-6 text-sm text-muted-foreground">ผลตรวจจะแสดงตรงนี้ ใช้ได้กับทุกสาย: ขายของทั่วไป คลินิก สุขภาพ เกม และการเงิน ส่วนสินค้าต้องห้าม เช่น การพนัน ระบบจะแจ้งว่ายิงไม่ได้</div>}
        </div>
      </div>
    </div>
  );
}
