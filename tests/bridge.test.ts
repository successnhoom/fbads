import { test } from "node:test";
import assert from "node:assert/strict";
import { bridgeInput, clickRate, isSafeTarget, parseDataUrl, randomSlug } from "../lib/bridge";

test("ปลายทางต้องเป็น https เท่านั้น", () => {
  assert.equal(isSafeTarget("https://s.shopee.co.th/abc"), true);
  assert.equal(isSafeTarget("http://shopee.co.th/x"), false);
  assert.equal(isSafeTarget("javascript:alert(1)"), false);
  assert.equal(isSafeTarget("not a url"), false);
});

test("ตรวจข้อมูลหน้าคั่น", () => {
  const ok = bridgeInput.parse({ title: "หม้อทอด", targetUrl: "https://s.shopee.co.th/abc", pixelId: "1559826026041394" });
  assert.equal(ok.buttonText, "ดูราคาล่าสุดใน Shopee");
  assert.throws(() => bridgeInput.parse({ title: "หม้อทอด", targetUrl: "javascript:alert(1)" }));
  assert.throws(() => bridgeInput.parse({ title: "หม้อทอด", targetUrl: "https://a.co/x", pixelId: "abc');alert(1)//" }));
  assert.throws(() => bridgeInput.parse({ title: "หม้อทอด", targetUrl: "https://a.co/x", slug: "../admin" }));
  assert.throws(() => bridgeInput.parse({ title: "หม้อทอด", targetUrl: "https://a.co/x", imageData: "data:text/html;base64,AAAA" }));
});

test("slug สุ่มและอัตรากด", () => {
  assert.match(randomSlug(), /^[a-z0-9]{6}$/);
  assert.equal(clickRate(0, 0), 0);
  assert.equal(clickRate(200, 37), 18.5);
  assert.equal(parseDataUrl("data:image/jpeg;base64,/9j/4AAQ")?.mime, "image/jpeg");
  assert.equal(parseDataUrl("data:image/svg+xml;base64,AAAA"), null);
});
