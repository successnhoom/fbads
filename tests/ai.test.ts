import { test } from "node:test";
import assert from "node:assert/strict";
import { AiTimeoutError, withDeadline } from "../lib/ai/claude";
import { pool } from "../lib/ai/audience";

test("AI ที่ตอบไม่ทันถูกตัดพร้อมข้อความที่ผู้ใช้อ่านเข้าใจ", async () => {
  let aborted = false;
  let reject: (e: Error) => void = () => {};
  const slow = { finalMessage: () => new Promise<string>((_, rej) => { reject = rej; }), abort: () => { aborted = true; reject(new Error("aborted")); } };
  await assert.rejects(withDeadline(slow, 20), AiTimeoutError);
  assert.equal(aborted, true);
  assert.equal(await withDeadline({ finalMessage: async () => "ok", abort: () => {} }, 50), "ok");
  await assert.rejects(withDeadline({ finalMessage: async () => { throw new Error("boom"); }, abort: () => {} }, 50), /boom/);
});

test("pool จำกัดจำนวนงานพร้อมกันและคืนผลตามลำดับ", async () => {
  let running = 0, peak = 0;
  const out = await pool([5, 1, 4, 2, 3], 2, async (n) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, n)); running--; return n * 2; });
  assert.deepEqual(out, [10, 2, 8, 4, 6]);
  assert.ok(peak <= 2);
  assert.deepEqual(await pool([], 3, async (n: number) => n), []);
});
