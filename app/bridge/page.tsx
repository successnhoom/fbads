"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, ImagePlus, Link2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui/misc";
import { api, useFetch, type AccountInfo } from "@/lib/client";
import { clickRate } from "@/lib/bridge";

interface Row { id: string; slug: string; title: string; price: string | null; targetUrl: string; pixelId: string | null; views: number; clicks: number; createdAt: string }

/** ย่อรูปในเบราว์เซอร์ให้กว้างไม่เกิน 900px แล้วแปลงเป็น JPEG */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 900 / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.8, 0.65, 0.5, 0.35]) {
    const data = canvas.toDataURL("image/jpeg", q);
    if (data.length < 550_000) return data;
  }
  throw new Error("รูปใหญ่เกินไป ลองใช้รูปที่เล็กลง");
}

const EMPTY = { title: "", description: "", price: "", targetUrl: "", buttonText: "ดูราคาล่าสุดใน Shopee", slug: "", imageData: "" };

export default function BridgePage() {
  const { data: accounts } = useFetch<AccountInfo[]>("/api/accounts");
  const active = accounts?.find((a) => a.isActive) || accounts?.[0];
  const { data: meta } = useFetch<{ pixels: Array<{ id: string; name: string }> }>(active ? `/api/accounts/meta?accountId=${active.id}` : null, [active?.id]);
  const { data, error, loading, reload } = useFetch<{ pages: Row[] }>("/api/bridge");
  const [form, setForm] = useState(EMPTY);
  const [pixelId, setPixelId] = useState("");
  const [saving, setSaving] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => {
    if (pixelId) return;
    const last = data?.pages?.find((p) => p.pixelId)?.pixelId;
    const pixels = (meta?.pixels || []).filter((p) => /^\d{5,20}$/.test(p.id));
    setPixelId(last || pixels.find((p) => /shopee|affiliate/i.test(p.name))?.id || pixels[0]?.id || "");
  }, [data, meta, pixelId]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { const imageData = await shrinkImage(file); setForm((f) => ({ ...f, imageData })); } catch (err) { toast.error((err as Error).message); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/bridge", { method: "POST", json: { ...form, pixelId } });
      toast.success("สร้างหน้าคั่นแล้ว คัดลอกลิงก์ไปใช้ยิงแอดได้เลย");
      setForm(EMPTY);
      reload();
    } catch (err) { toast.error((err as Error).message); } finally { setSaving(false); }
  };
  const remove = async (r: Row) => {
    if (!confirm(`ลบหน้าคั่น "${r.title}"? ลิงก์นี้จะใช้ไม่ได้อีก ถ้ามีแอดที่ใช้ลิงก์นี้อยู่ แอดจะพาคนไปหน้าว่าง`)) return;
    try { await api(`/api/bridge/${r.id}`, { method: "DELETE" }); toast.success("ลบแล้ว"); reload(); } catch (err) { toast.error((err as Error).message); }
  };
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); toast.success("คัดลอกลิงก์แล้ว"); } catch { toast.error("คัดลอกไม่สำเร็จ กดค้างที่ลิงก์เพื่อคัดลอกเอง"); }
  };

  const pixels = (meta?.pixels || []).filter((p) => /^\d{5,20}$/.test(p.id));
  return (
    <div className="space-y-6">
      <PageHeader title="หน้าคั่น Shopee" description="สร้างหน้าสินค้าในเว็บเราเองที่ฝังพิกเซลไว้ แล้วส่งคนต่อไป Shopee ใช้ลิงก์หน้านี้ยิงแอดแทนลิงก์ affiliate ตรง ๆ" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>สร้างหน้าคั่นใหม่</CardTitle>
            <CardDescription>ใส่ข้อมูลสินค้าและลิงก์ affiliate ของคุณ</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-4">
              <Field label="ลิงก์ affiliate Shopee" hint="ลิงก์ที่ได้จาก Shopee Affiliate ต้องขึ้นต้นด้วย https://">
                <Input required value={form.targetUrl} onChange={set("targetUrl")} placeholder="https://s.shopee.co.th/..." />
              </Field>
              <Field label="ชื่อสินค้า / หัวข้อ">
                <Input required value={form.title} onChange={set("title")} placeholder="เช่น หม้อทอดไร้น้ำมัน 5 ลิตร รุ่นขายดี" />
              </Field>
              <Field label="ราคา (ไม่ใส่ก็ได้)">
                <Input value={form.price} onChange={set("price")} placeholder="เช่น ฿899 จากปกติ ฿1,590" />
              </Field>
              <Field label="จุดเด่น / รีวิวสั้น ๆ" hint="เขียนเองด้วยคำของคุณ หน้าที่มีเนื้อหาจริงผ่านการอนุมัติแอดง่ายกว่า">
                <Textarea rows={5} value={form.description} onChange={set("description")} placeholder={"ทอดกรอบไม่อมน้ำมัน\nล้างง่าย ถอดชิ้นส่วนได้\nใช้มา 3 เดือน ยังดีเหมือนเดิม"} />
              </Field>
              <Field label="รูปสินค้า">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/15 p-3 text-sm text-muted-foreground hover:bg-white/5">
                  {form.imageData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.imageData} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  ) : <ImagePlus className="h-6 w-6" />}
                  <span>{form.imageData ? "กดเพื่อเปลี่ยนรูป" : "กดเพื่อเลือกรูปจากเครื่อง"}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={pickImage} />
                </label>
              </Field>
              <Field label="ข้อความบนปุ่ม">
                <Input required value={form.buttonText} onChange={set("buttonText")} />
              </Field>
              <Field label="พิกเซลที่ใช้เก็บข้อมูล" hint={pixels.length ? undefined : "ไม่พบพิกเซลในบัญชีนี้ ใส่รหัสพิกเซลเองได้"}>
                {pixels.length ? (
                  <Select value={pixelId} onChange={(e) => setPixelId(e.target.value)}>
                    <option value="">ไม่ใช้พิกเซล</option>
                    {pixels.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                  </Select>
                ) : <Input value={pixelId} onChange={(e) => setPixelId(e.target.value.trim())} placeholder="เช่น 1559826026041394" inputMode="numeric" />}
              </Field>
              <Field label="ชื่อลิงก์ (ไม่ใส่ก็ได้)" hint="อังกฤษตัวเล็ก ตัวเลข และ - เช่น air-fryer ถ้าเว้นว่างระบบตั้งให้">
                <Input value={form.slug} onChange={set("slug")} placeholder="air-fryer" />
              </Field>
              <Button type="submit" disabled={saving} className="w-full"><Link2 className="mr-2 h-4 w-4" />{saving ? "กำลังสร้าง..." : "สร้างหน้าคั่น"}</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>หน้าคั่นของคุณ</CardTitle>
            <CardDescription>คนเข้า = เปิดหน้านี้ · กดไป Shopee = กดปุ่มในหน้า ยอดขายจริงดูที่ Shopee Affiliate</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading && <Loading />}
            {error && <ErrorBox error={error} />}
            {!loading && !error && !data?.pages.length && <Empty text="ยังไม่มีหน้าคั่น สร้างอันแรกจากฟอร์มด้านซ้าย" />}
            {data?.pages.map((r) => {
              const url = `${origin}/go/${r.slug}`;
              return (
                <div key={r.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{r.title}</div>
                      <div className="truncate text-xs text-muted-foreground">{url}</div>
                    </div>
                    <button onClick={() => remove(r)} className="shrink-0 text-muted-foreground hover:text-red-400" aria-label="ลบ"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                    <div className="rounded-lg bg-white/5 p-2"><div className="text-lg font-semibold">{r.views.toLocaleString()}</div><div className="text-xs text-muted-foreground">คนเข้า</div></div>
                    <div className="rounded-lg bg-white/5 p-2"><div className="text-lg font-semibold">{r.clicks.toLocaleString()}</div><div className="text-xs text-muted-foreground">กดไป Shopee</div></div>
                    <div className="rounded-lg bg-white/5 p-2"><div className="text-lg font-semibold">{clickRate(r.views, r.clicks)}%</div><div className="text-xs text-muted-foreground">อัตรากด</div></div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => copy(url)}><Copy className="mr-1.5 h-3.5 w-3.5" />คัดลอกลิงก์</Button>
                    <a href={`/go/${r.slug}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><ExternalLink className="mr-1.5 h-3.5 w-3.5" />เปิดดู</Button></a>
                  </div>
                  {!r.pixelId && <div className="mt-2 text-xs text-amber-400">หน้านี้ไม่ได้ใส่พิกเซล Facebook จะไม่ได้ข้อมูล</div>}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
