/**
 * จัดอันดับโพสต์ที่ควรนำมายิงแอด จากหลักฐานแบบออร์แกนิก (pure – ทดสอบได้)
 * หลักคิด: โพสต์ที่คนตอบรับดีอยู่แล้วโดยไม่เสียเงิน มักเป็นแอดที่ดี การจ่ายเงินช่วยขยายสิ่งที่เวิร์ก ไม่ได้ช่วยโพสต์ที่นิ่ง
 */
import type { PagePost } from "@/lib/meta/types";

export interface ScoredPost extends PagePost {
  score: number; // คะแนนถ่วงน้ำหนัก: แชร์ > คอมเมนต์ > ไลก์
  ratio: number; // เทียบกับค่ากลางของเพจ (1 = เท่าค่ากลาง)
  tier: "top" | "good" | "normal" | "weak";
  reason: string;
}

export const engagementScore = (p: Pick<PagePost, "likes" | "comments" | "shares">) => p.likes + p.comments * 2 + p.shares * 3;

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function rankPosts(posts: PagePost[]): ScoredPost[] {
  const scores = posts.map(engagementScore);
  const med = median(scores);
  return posts
    .map((p, i) => {
      const score = scores[i];
      const ratio = med > 0 ? score / med : score > 0 ? 2 : 0;
      const enough = posts.length >= 3; // โพสต์น้อยเกินไปเทียบกันไม่ได้
      let tier: ScoredPost["tier"] = "normal";
      let reason = "ผลตอบรับใกล้เคียงโพสต์ทั่วไปของเพจ";
      if (score === 0) { tier = "weak"; reason = "ยังไม่มีคนตอบรับเลย การยิงแอดมักไม่ช่วยโพสต์ที่นิ่ง"; }
      else if (enough && ratio >= 2) { tier = "top"; reason = `คนตอบรับมากกว่าโพสต์ทั่วไปของเพจ ${ratio.toFixed(1)} เท่า เหมาะนำมายิงที่สุด`; }
      else if (enough && ratio >= 1.3) { tier = "good"; reason = `คนตอบรับดีกว่าโพสต์ทั่วไปของเพจ ${ratio.toFixed(1)} เท่า`; }
      else if (enough && ratio < 0.5) { tier = "weak"; reason = "คนตอบรับน้อยกว่าโพสต์ทั่วไปของเพจมาก ลองเลือกโพสต์อื่นก่อน"; }
      // แชร์เยอะ = อย่างน้อย 5 ครั้ง และไม่น้อยกว่า 5% ของยอดไลก์
  if (p.shares >= 5 && p.shares >= Math.max(1, p.likes) * 0.05 && tier !== "weak") reason += " และมีคนแชร์เยอะ ซึ่งเป็นสัญญาณที่แรงที่สุด";
      return { ...p, score, ratio, tier, reason };
    })
    .sort((a, b) => b.score - a.score);
}
