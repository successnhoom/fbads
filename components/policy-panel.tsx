import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { cn } from "@/lib/utils";
import { VERDICT_TH, type PolicyResult } from "@/lib/policy/rules";

/** แสดงผลตรวจกฎโฆษณา: คำตัดสิน จุดที่เสี่ยง วิธีแก้ และสิ่งที่ต้องเตรียม */
export function PolicyPanel({ policy, compact }: { policy: PolicyResult; compact?: boolean }) {
  const Icon = policy.verdict === "block" ? ShieldX : policy.verdict === "warn" ? ShieldAlert : ShieldCheck;
  const tone = policy.verdict === "block" ? "border-red-400/40 bg-red-500/10" : policy.verdict === "warn" ? "border-amber-400/30 bg-amber-500/10" : "border-emerald-400/30 bg-emerald-500/10";
  return (
    <div className={cn("rounded-xl border p-3 text-xs", tone)} data-policy={policy.verdict}>
      <div className="flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 shrink-0" /> ตรวจกฎโฆษณา: {VERDICT_TH[policy.verdict]}</div>
      <div className="mt-1 text-muted-foreground">ประเภทที่ตรวจพบ: {policy.verticalLabel}</div>
      {policy.findings.map((f, i) => (
        <div key={i} className="mt-2 rounded-lg bg-black/20 p-2">
          <div className="font-medium">{f.severity === "block" ? "⛔" : "⚠️"} {f.title} <span className="font-normal text-muted-foreground">– พบคำว่า "{f.match}"</span></div>
          <div className="mt-0.5 text-muted-foreground">{f.why}</div>
          <div className="mt-0.5">วิธีแก้: {f.fix}</div>
        </div>
      ))}
      {!compact || policy.verdict !== "pass" ? (
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-muted-foreground">{policy.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
      ) : null}
    </div>
  );
}
