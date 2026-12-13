import { ensureSchema, prisma } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { MetaClient } from "@/lib/meta/client";
import { DEMO_ACCOUNT_ID, DemoMetaClient, isDemoMode } from "@/lib/meta/demo";
import { PIPEBOARD_PREFIX, PipeboardMetaClient } from "@/lib/meta/pipeboard";
import { realAccountBlocker } from "@/lib/env";
import type { AdAccount, AutomationSettings } from "@prisma/client";

/** โหมดสาธิต: สร้างบัญชีจำลองให้อัตโนมัติถ้ายังไม่มี */
async function ensureDemoAccount() {
  if (!isDemoMode()) return;
  const existing = await prisma.adAccount.findUnique({ where: { id: DEMO_ACCOUNT_ID } });
  if (existing) return;
  const anyActive = await prisma.adAccount.findFirst({ where: { isActive: true } });
  // หลายคำขอเข้ามาพร้อมกันตอนเปิดครั้งแรกได้ จึงใช้ upsert กันชนกัน
  await prisma.adAccount.upsert({
    where: { id: DEMO_ACCOUNT_ID },
    update: {},
    create: { id: DEMO_ACCOUNT_ID, name: "ร้านสาธิต (Demo)", currency: "THB", timezone: "Asia/Bangkok", accessTokenEnc: encrypt("demo-token"), businessName: "Demo Business", isActive: !anyActive, pageId: "page_demo", pixelId: "px_demo" },
  });
  await prisma.automationSettings.upsert({ where: { accountId: DEMO_ACCOUNT_ID }, update: {}, create: { accountId: DEMO_ACCOUNT_ID, targetCpa: 80, dailyBudgetCap: 2000 } });
}

/** ถ้าตั้ง META_ACCESS_TOKEN ไว้แต่ยังไม่มีบัญชีจริง → เชื่อมต่อให้อัตโนมัติ (ครั้งเดียวต่อ process) */
const g = globalThis as unknown as { envTokenTried?: boolean };
async function ensureEnvTokenAccounts() {
  const pb = process.env.PIPEBOARD_API_TOKEN;
  const token = process.env.META_ACCESS_TOKEN || pb;
  if (!token || g.envTokenTried) return;
  g.envTokenTried = true;
  const real = await prisma.adAccount.count({ where: { id: { not: DEMO_ACCOUNT_ID } } });
  if (real > 0) return;
  try {
    await connectWithToken(token, undefined, process.env.META_ACCESS_TOKEN ? "meta" : "pipeboard");
  } catch (e) {
    console.error("[accounts] auto-connect with env token failed:", (e as Error).message);
    g.envTokenTried = false; // ลองใหม่รอบหน้า
  }
}

async function prepare() {
  await ensureSchema();
  await ensureDemoAccount();
  await ensureEnvTokenAccounts();
}

export async function listAccounts() {
  await prepare();
  return prisma.adAccount.findMany({ orderBy: { createdAt: "asc" }, include: { settings: true } });
}

/** บัญชีที่เลือกใช้งานอยู่ (isActive) หรือบัญชีแรก */
export async function getActiveAccount(accountId?: string | null) {
  await prepare();
  if (accountId) {
    const a = await prisma.adAccount.findUnique({ where: { id: accountId }, include: { settings: true } });
    if (a) return a;
  }
  const active = await prisma.adAccount.findFirst({ where: { isActive: true }, include: { settings: true } });
  if (active) return active;
  return prisma.adAccount.findFirst({ orderBy: { createdAt: "asc" }, include: { settings: true } });
}

export function clientFor(account: AdAccount) {
  if (account.id === DEMO_ACCOUNT_ID) return new DemoMetaClient();
  const token = decrypt(account.accessTokenEnc);
  if (token.startsWith(PIPEBOARD_PREFIX)) return new PipeboardMetaClient(token.slice(PIPEBOARD_PREFIX.length), account.id);
  return new MetaClient(token);
}

export async function requireAccount(accountId?: string | null) {
  const account = await getActiveAccount(accountId);
  if (!account) throw new Error("ยังไม่ได้เชื่อมต่อบัญชีโฆษณา ไปที่หน้า ตั้งค่า เพื่อเชื่อมต่อก่อน");
  return { account, client: clientFor(account), settings: account.settings ?? (await ensureSettings(account.id)) };
}

export async function ensureSettings(accountId: string): Promise<AutomationSettings> {
  return prisma.automationSettings.upsert({ where: { accountId }, update: {}, create: { accountId } });
}

/** บันทึก token + ดึงบัญชีโฆษณาทั้งหมดที่ token เข้าถึงได้ */
export async function connectWithToken(token: string, expiresInSec?: number, provider: "meta" | "pipeboard" = "meta") {
  const blocker = realAccountBlocker();
  if (blocker) throw new Error(blocker);
  await ensureSchema();
  const client = provider === "pipeboard" ? new PipeboardMetaClient(token) : new MetaClient(token);
  const accounts = await client.adAccounts();
  if (!accounts.length) throw new Error(provider === "pipeboard" ? "Pipeboard token นี้ยังไม่เห็นบัญชีโฆษณา – เข้า pipeboard.co แล้วเชื่อม Facebook ก่อน" : "token นี้ไม่มีสิทธิ์เข้าถึงบัญชีโฆษณาใดเลย");
  const enc = encrypt(provider === "pipeboard" ? PIPEBOARD_PREFIX + token : token);
  const expiresAt = expiresInSec ? new Date(Date.now() + expiresInSec * 1000) : null;
  const existingActive = await prisma.adAccount.findFirst({ where: { isActive: true } });
  for (const [i, a] of accounts.entries()) {
    await prisma.adAccount.upsert({
      where: { id: a.id },
      update: { name: a.name, currency: a.currency, timezone: a.timezone_name, accessTokenEnc: enc, tokenExpiresAt: expiresAt, businessName: a.business?.name },
      create: {
        id: a.id,
        name: a.name,
        currency: a.currency,
        timezone: a.timezone_name,
        accessTokenEnc: enc,
        tokenExpiresAt: expiresAt,
        businessName: a.business?.name,
        isActive: !existingActive && i === 0,
      },
    });
    await ensureSettings(a.id);
  }
  return accounts;
}

export async function setActiveAccount(id: string) {
  await prisma.$transaction([
    prisma.adAccount.updateMany({ data: { isActive: false } }),
    prisma.adAccount.update({ where: { id }, data: { isActive: true } }),
  ]);
}
