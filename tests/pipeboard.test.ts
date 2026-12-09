import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { MetaApiError } from "../lib/meta/client";

// ทดสอบตัวเชื่อม Pipeboard กับเซิร์ฟเวอร์จำลอง 2 แบบ: JSON ธรรมดา และ SSE + ต้อง initialize ก่อน
const servers: ChildProcess[] = [];
function start(port: number, env: Record<string, string> = {}) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(process.execPath, ["tests/mocks/pipeboard-mock.mjs", String(port)], { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "inherit"] });
    servers.push(p);
    p.stdout!.once("data", () => resolve());
    p.once("error", reject);
  });
}
before(async () => {
  await start(3998);
  await start(3997, { MOCK_SSE: "1", MOCK_REQUIRE_INIT: "1", MOCK_LEGACY: "1" });
});
after(() => servers.forEach((s) => s.kill()));

async function client(port: number, token = "pb_test_token", accountId = "act_777") {
  process.env.PIPEBOARD_MCP_URL = `http://localhost:${port}/`;
  const { PipeboardMetaClient } = await import("../lib/meta/pipeboard");
  return new PipeboardMetaClient(token, accountId);
}

for (const [label, port] of [["JSON รูปแบบบริการจริง", 3998], ["SSE + initialize + รุ่นไม่มี time_breakdown", 3997]] as const) {
  test(`[${label}] อ่านบัญชี โครงสร้าง และ insights`, async () => {
    const c = await client(port);
    const accounts = await c.adAccounts();
    assert.equal(accounts[0].id, "act_777");
    assert.equal(accounts[0].currency, "THB");
    const adsets = await c.adSets("act_777");
    assert.equal(adsets.length, 3);
    // ad set ใต้แคมเปญที่หยุด ต้องถูกมองว่าไม่ได้วิ่งจริง
    assert.equal(adsets.find((a) => a.id === "as3")!.effective_status, "CAMPAIGN_PAUSED");
    const daily = await c.insights("act_777", { level: "account", since: "2026-01-01", until: "2026-01-03", daily: true });
    assert.equal(daily.length, 3);
    assert.deepEqual(daily.map((d) => d.date_start), ["2026-01-01", "2026-01-02", "2026-01-03"]);
    assert.equal(daily[0].spend, "880");
    const byAdset = await c.insights("act_777", { level: "adset", since: "2026-01-01", until: "2026-01-07" });
    assert.equal(byAdset.find((r) => r.adset_id === "as1")!.spend, String(480 * 7));
    if (port === 3998) {
      // บริการจริง: ตัวเลขรายวันของแต่ละ ad set มาจาก segmented_metrics (หลายแถวต่อวัน)
      const adsetDaily = await c.insights("act_777", { level: "adset", since: "2026-01-01", until: "2026-01-02", daily: true });
      assert.equal(adsetDaily.filter((r) => r.adset_id === "as1").length, 2);
      assert.equal(adsetDaily.find((r) => r.adset_id === "as2" && r.date_start === "2026-01-02")!.spend, "400");
      assert.equal((await c.pixels("act_777"))[0].id, "px9");
      assert.equal((await c.customAudiences("act_777"))[0].subtype, "CUSTOM");
    }
  });
}

test("แก้ไข: งบเป็นหน่วยสตางค์ ใช้ tool ตามชนิด และไล่หาชนิดเองเมื่อไม่ระบุ", async () => {
  const c = await client(3998);
  await c.updateDailyBudget("as1", 600, "THB", "adset");
  await c.updateStatus("c1", "PAUSED"); // ไม่ระบุชนิด → ลอง adset ก่อนแล้วค่อย campaign
  const calls = (await (await fetch("http://localhost:3998/__calls")).json()) as Array<{ name: string; args: Record<string, unknown> }>;
  const budget = calls.find((x) => x.name === "update_adset" && x.args.adset_id === "as1");
  assert.equal(budget!.args.daily_budget, 60000);
  assert.ok(calls.some((x) => x.name === "update_campaign" && x.args.campaign_id === "c1" && x.args.status === "PAUSED"));
  const adsets = await c.adSets("act_777"); // cache ต้องถูกล้างหลังแก้ไข
  assert.equal(adsets.find((a) => a.id === "as1")!.daily_budget, "60000");
  assert.equal(adsets.find((a) => a.id === "as1")!.effective_status, "CAMPAIGN_PAUSED");
});

test("token ผิด → ข้อความบอกให้สร้าง token ใหม่", async () => {
  const c = await client(3998, "wrong");
  await assert.rejects(() => c.adAccounts(), (e: unknown) => e instanceof MetaApiError && e.code === 190 && /pipeboard\.co\/api-tokens/.test(e.message));
});

test("error จาก Meta ที่ส่งผ่าน Pipeboard ถูกแปลงเป็น MetaApiError พร้อม code", async () => {
  const c = await client(3998);
  await assert.rejects(() => c.updateStatus("nope", "PAUSED", "adset"), (e: unknown) => e instanceof MetaApiError && e.code === 100 && e.subcode === 33);
});
