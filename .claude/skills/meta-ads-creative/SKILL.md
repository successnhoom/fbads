---
name: meta-ads-creative
description: Use when writing or improving Meta (Facebook/Instagram) ad creative — hooks, the first three seconds of a video, primary text, headlines, static text-led concepts, choosing which angle to test next, or diagnosing why an ad gets seen but not clicked. Gives a hook generation system, opening moves, awareness-stage headline treatments, copy formulas, and a funnel for finding which part of an ad to fix.
---

# Meta Ads Creative

Creative is the biggest lever on Meta: the hook decides whether the rest of the ad is seen, and distinct hooks reach distinct people. This skill bundles three references from coreyhaines31/marketingskills.

## How to use

1. For hooks and video openings read [references/hook-system.md](references/hook-system.md). Work top-down: segment, motivation in the customer's own words, format, then the hook. Write all three components (visual action, spoken line, caption) and make sure they do not repeat each other.
2. For text-led static ads read [references/awareness-headlines.md](references/awareness-headlines.md). Pick the treatment from what the reader already knows (unaware, problem-aware, solution-aware, product-aware).
3. For primary text and headline structures read [references/ad-copy-templates.md](references/ad-copy-templates.md).

## Rules that matter most

- Generate across a matrix of segment x motivation. Ten hooks for ten cells beat thirty rewordings of one.
- No invented claims, numbers or testimonials. Use the customer's real words where available.
- When an ad underperforms, read the funnel before rewriting: weak stop rate means the visual, weak hold means what follows the hook, weak CTR means the promise or offer, weak conversion means the landing page does not continue the ad.
- Change one component per test.
- Test cheap versions of a hunch first; spend production budget only on angles that already showed a signal.

## Adapting it

The examples are English B2B SaaS and DTC. For Thai small-business ads keep the structures and replace the vocabulary with how customers actually talk in comments and chat. Some links inside the references point to files of the upstream repository that are not bundled here (creative-roadmap, static templates, SKILL.md modes). Read them upstream if needed: https://github.com/coreyhaines31/marketingskills

## This project

`lib/ai/creative.ts` applies the hook matrix and opening moves when the app writes ad copy, and `lib/boost-score.ts` ranks page posts by organic proof before they are boosted.
