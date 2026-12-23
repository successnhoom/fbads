---
name: google-ads-rsa-copy
description: Use when writing or improving Google Search ad copy (Responsive Search Ads) in Thai or English — headlines, descriptions, display paths, keyword-to-ad relevance, or fixing "Poor"/"Average" ad strength. Gives the hard limits, a headline mix that survives Google's shuffling, Thai character-counting rules, and what gets ads disapproved.
---

# Google Responsive Search Ad copy

Written for this project. The same rules are enforced in code in `lib/google/plan.ts` (`fitTexts`, `cleanAdText`, `GOOGLE_SYSTEM`); keep the two in step.

## Hard limits (the API rejects anything over)

| Part | Count | Max length |
|---|---|---|
| Headlines | 3 to 15 | 30 characters |
| Descriptions | 2 to 4 | 90 characters |
| Path 1, Path 2 | optional | 15 characters each, no spaces |

Thai: count every code point, including vowels above and below, tone marks and spaces. Verified against the live service on 2026-12-23: a 40 code point Thai headline was rejected as "exceeds maximum length of 30 (got 40)". Do not rely on the looser on-screen width.

## Headlines must work in any order

Google shows 2 or 3 headlines in an order it picks, and may drop one. So:

- Every headline is a complete thought on its own. Never split a sentence across two headlines.
- No two headlines say the same thing with words swapped. Near-duplicates lower ad strength and waste slots.
- Do not pin unless a legal line must always show. Pinning cuts the combinations Google can test.

Aim for 12 to 15 headlines in this mix:

1. Keyword match, 3 to 4: the main search terms almost word for word. This drives ad relevance.
2. Benefit or difference, 3 to 4: what the buyer gets, in their words.
3. Offer or price, 2 to 3: only facts the advertiser supplied.
4. Call to action, 2 to 3: "ดูราคาล่าสุด", "สั่งซื้อออนไลน์".
5. Trust, 1 to 2: only claims that can be proven on the landing page.

Descriptions: 4 of them, each readable alone. Two expand the main benefit, one handles the usual objection (delivery, returns, warranty), one restates the offer with a call to action.

## What gets disapproved

- Emoji, repeated punctuation ("!!", "..."), an exclamation mark in a headline, ALL CAPS words, spaced-out letters.
- Phone numbers in ad text, "click here" / "คลิกที่นี่".
- Superlatives without third-party proof on the landing page ("ดีที่สุด", "อันดับ 1").
- Prices, discounts or stock claims that the landing page does not show.
- Health, finance and other restricted claims: run the text through `checkPolicy` in `lib/policy/rules.ts` first.
- A competitor's trademark in ad text.

Never invent prices, reviews, awards or certifications. Never suggest misspelling a word to get past review; that is a circumventing-systems violation and can suspend the account.

## Keyword to ad to page

The three must match. If the ad group's keywords are about "แปรงขัดไฟฟ้า", that phrase belongs in at least three headlines and on the landing page. If keywords cover two different intents, split them into two ad groups rather than writing one vague ad.

## Improving a running ad

Read asset performance labels after about 2 weeks and 2,000+ impressions: replace "Low" assets with a new angle, keep "Best", leave "Learning" alone. Edit by adding a new ad next to the old one and pausing the loser later; rewriting a running ad resets its history.
