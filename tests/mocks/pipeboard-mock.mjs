// เซิร์ฟเวอร์จำลอง Pipeboard Meta Ads MCP (streamable HTTP, JSON-RPC 2.0) สำหรับทดสอบตัวเชื่อม
// ใช้: node tests/mocks/pipeboard-mock.mjs [port]   ตัวแปร MOCK_SSE=1 ตอบแบบ SSE, MOCK_REQUIRE_INIT=1 บังคับ initialize ก่อน
import http from "node:http";

const PORT = Number(process.argv[2] || 3998);
const TOKEN = "pb_test_token";
const SSE = process.env.MOCK_SSE === "1";
const REQUIRE_INIT = process.env.MOCK_REQUIRE_INIT === "1";
// MOCK_LEGACY=1 = เซิร์ฟเวอร์รุ่นที่ไม่รู้จัก time_breakdown (ทดสอบทางสำรองของตัวเชื่อม)
const LEGACY = process.env.MOCK_LEGACY === "1";
const sessions = new Set();
export const calls = [];

const campaigns = [
  { id: "c1", name: "ขายเซรั่ม", objective: "OUTCOME_SALES", status: "ACTIVE" },
  { id: "c2", name: "ทักแชท (หยุดอยู่)", objective: "OUTCOME_ENGAGEMENT", status: "PAUSED" },
];
const adsets = [
  { id: "as1", name: "ผู้หญิง 25-45", campaign_id: "c1", status: "ACTIVE", daily_budget: "50000", optimization_goal: "OFFSITE_CONVERSIONS" },
  { id: "as2", name: "Broad", campaign_id: "c1", status: "ACTIVE", daily_budget: "40000", optimization_goal: "OFFSITE_CONVERSIONS" },
  { id: "as3", name: "ทักแชท broad", campaign_id: "c2", status: "ACTIVE", daily_budget: "20000", optimization_goal: "CONVERSATIONS" },
];
const ads = [{ id: "ad1", name: "Ad A", adset_id: "as1", campaign_id: "c1", status: "ACTIVE", effective_status: "ACTIVE" }];
const perf = { as1: [480, 9], as2: [400, 4], as3: [0, 0] };

function insights(a) {
  const range = typeof a.time_range === "object" ? a.time_range : { since: "2026-01-01", until: "2026-01-07" };
  if (a.time_breakdown === "day" && !LEGACY) {
    // รูปแบบเดียวกับบริการจริง: หนึ่ง segment ต่อวัน, metrics เป็น object เมื่อมีแถวเดียว และเป็น array เมื่อมีหลายแถว
    const segs = [];
    for (let d = new Date(range.since); d <= new Date(range.until); d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.toISOString().slice(0, 10);
      const rows = insights({ ...a, time_breakdown: undefined, time_range: { since: day, until: day } }).data;
      segs.push({ period: day, period_start: day, period_end: day, metrics: rows.length === 1 ? rows[0] : rows });
    }
    return { object_id: a.object_id, level: a.level, time_breakdown: "day", total_segments: segs.length, segmented_metrics: segs };
  }
  const tr = range;
  const days = Math.round((new Date(tr.until) - new Date(tr.since)) / 86400000) + 1;
  const level = a.level || "account";
  const groups = level === "account" ? [null] : level === "campaign" ? campaigns : level === "adset" ? adsets : ads;
  const rows = [];
  for (const grp of groups) {
    const ids = level === "account" ? adsets : level === "campaign" ? adsets.filter((x) => x.campaign_id === grp.id) : level === "adset" ? [grp] : [adsets.find((x) => x.id === grp.adset_id)];
    const spend = ids.reduce((s, x) => s + perf[x.id][0], 0) * days;
    const purchases = ids.reduce((s, x) => s + perf[x.id][1], 0) * days;
    if (!spend && level !== "account") continue;
    rows.push({
      date_start: tr.since, date_stop: tr.until,
      ...(grp && level === "campaign" ? { campaign_id: grp.id, campaign_name: grp.name } : {}),
      ...(grp && level === "adset" ? { adset_id: grp.id, adset_name: grp.name, campaign_id: grp.campaign_id } : {}),
      ...(grp && level === "ad" ? { ad_id: grp.id, ad_name: grp.name, adset_id: grp.adset_id, campaign_id: grp.campaign_id } : {}),
      ...(a.breakdown?.includes("age") ? { age: "25-34", gender: "female" } : {}),
      ...(a.breakdown?.includes("publisher_platform") ? { publisher_platform: "facebook", platform_position: "feed" } : {}),
      spend: String(spend), impressions: String(spend * 40), reach: String(spend * 25), clicks: String(Math.round(spend * 0.6)), frequency: "1.6",
      actions: [{ action_type: "omni_purchase", value: String(purchases) }, { action_type: "link_click", value: String(Math.round(spend * 0.5)) }],
      action_values: [{ action_type: "omni_purchase", value: String(purchases * 590) }],
    });
  }
  return { data: rows };
}

const tools = {
  get_ad_accounts: () => ({ data: [{ id: "act_777", account_id: "777", name: "ร้านผ่าน Pipeboard", currency: "THB", account_status: 1 }] }),
  get_account_pages: () => ({ data: [{ id: "page9", name: "เพจ Pipeboard" }] }),
  get_campaigns: () => ({ data: campaigns }),
  get_pixels: () => ({ data: [{ id: "px9", name: "Pixel PB" }] }),
  get_custom_audiences: () => ({ audiences: [{ id: "ca9", name: "ลูกค้าเดิม", subtype: "CUSTOM", approximate_count_lower_bound: 1000 }] }),
  // บริการจริงส่ง effective_status เฉพาะเมื่อขอผ่าน fields
  get_adsets: (a) => ({ data: adsets.map((x) => (String(a.fields || "").includes("effective_status") ? { ...x, effective_status: x.status === "ACTIVE" && campaigns.find((c) => c.id === x.campaign_id)?.status !== "ACTIVE" ? "CAMPAIGN_PAUSED" : x.status } : x)) }),
  get_ads: () => ({ data: ads }),
  get_insights: insights,
  search_interests: (a) => ({ data: [{ id: "6003", name: a.query, audience_size_upper_bound: 1000000 }] }),
  estimate_audience_size: () => ({ success: true, estimated_audience_size: 500000, estimate_details: { users_lower_bound: 450000, users_upper_bound: 550000 } }),
  update_adset: (a) => { const x = adsets.find((y) => y.id === a.adset_id); if (!x) return { error: { message: "Unsupported post request", details: { error: { message: "Object with ID does not exist", code: 100, error_subcode: 33 } } } }; Object.assign(x, a.status ? { status: a.status } : {}, a.daily_budget ? { daily_budget: String(a.daily_budget) } : {}, a.name ? { name: a.name } : {}); return { success: true }; },
  update_campaign: (a) => { const x = campaigns.find((y) => y.id === a.campaign_id); if (!x) return { error: "Campaign not found" }; Object.assign(x, a.status ? { status: a.status } : {}, a.name ? { name: a.name } : {}); return { success: true }; },
  update_ad: (a) => { const x = ads.find((y) => y.id === a.ad_id); if (!x) return { error: "Ad not found" }; if (a.status) x.status = x.effective_status = a.status; return { success: true }; },
  create_campaign: (a) => { const id = `c_new_${campaigns.length}`; campaigns.push({ id, name: a.name, objective: a.objective, status: a.status, daily_budget: a.daily_budget ? String(a.daily_budget) : undefined }); return { id, success: true }; },
};

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    if (req.url?.startsWith("/__calls")) return res.end(JSON.stringify(calls));
    const auth = req.headers.authorization || "";
    if (auth !== `Bearer ${TOKEN}`) { res.statusCode = 401; return res.end(JSON.stringify({ error: "unauthorized" })); }
    const msg = JSON.parse(raw || "{}");
    const reply = (payload) => {
      const body = { jsonrpc: "2.0", id: msg.id, ...payload };
      if (SSE) { res.setHeader("content-type", "text/event-stream"); return res.end(`event: message\ndata: ${JSON.stringify(body)}\n\n`); }
      res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body));
    };
    if (msg.method === "initialize") { const sid = `s${sessions.size + 1}`; sessions.add(sid); res.setHeader("mcp-session-id", sid); return reply({ result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "mock-pipeboard", version: "1" } } }); }
    if (msg.method?.startsWith("notifications/")) { res.statusCode = 202; return res.end(); }
    if (REQUIRE_INIT && !sessions.has(String(req.headers["mcp-session-id"] || ""))) return reply({ error: { code: -32000, message: "Bad Request: Server not initialized" } });
    if (msg.method === "tools/call") {
      const { name, arguments: args = {} } = msg.params || {};
      calls.push({ name, args });
      const fn = tools[name];
      if (!fn) return reply({ error: { code: -32602, message: `Unknown tool: ${name}` } });
      return reply({ result: { content: [{ type: "text", text: JSON.stringify(fn(args), null, 2) }] } });
    }
    reply({ error: { code: -32601, message: "Method not found" } });
  });
}).listen(PORT, () => console.log(`mock pipeboard on :${PORT} sse=${SSE} requireInit=${REQUIRE_INIT}`));
