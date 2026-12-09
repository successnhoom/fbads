---
name: meta-ads-decision-system
description: Use when deciding what to do with running Meta (Facebook/Instagram) ads — kill, keep, swap, graduate or scale an ad or ad set, how fast to raise budget, how many ads a budget can support, when creative is fatigued, how to structure testing vs scaling campaigns, or how to plan creative volume in the Andromeda era. Gives quantified thresholds anchored on a target cost per result.
---

# Meta Ads Decision System

A quantified kill / keep / scale operating layer for Meta ads, plus the creative-first playbook for the Andromeda delivery system. Use it to turn performance numbers into decisions instead of opinions.

## How to use

1. Fix the anchor number first: the target cost per result the business can afford (the reference calls it TCPL; for an e-commerce or messaging account use target CPA). Every threshold is a multiple of it.
2. Read [references/meta-decision-system.md](references/meta-decision-system.md) for the rules: ad-count ceiling, two-campaign structure, the day-7 delivery check, the weekly quality evaluation, graduation criteria, fatigue bands, swap rules, the scaling protocol and the weekly cadence.
3. Read [references/meta-andromeda-playbook.md](references/meta-andromeda-playbook.md) when the question is about creative volume, broad targeting, variants, or sequencing.

## Rules that matter most

- Judge an ad only after it has spent about 3x the target cost per result. Less than that is not enough signal.
- Raise budget by at most 20% per step, and wait several days between steps. Bigger jumps reset the learning phase.
- Never pause a working ad without a replacement staged.
- Never edit creative inside a performing ad. Launch the new version beside it.
- Frequency above about 3.5 on cold audiences means fatigue: refresh creative or widen the audience before adding budget.
- You cannot scale budget ahead of creative supply.

## Adapting it

The reference was written for B2B lead generation in USD. The structure carries over to other accounts, but the benchmark numbers (CPM, CTR, CPL ranges, the $5,000-per-ad figure) do not. Recalibrate them on the account's own first 30 days and its own currency. Where the reference says "qualified lead", substitute the account's real business result (purchase, booked conversation, qualified chat).

Some links inside the reference files point to sibling files of the upstream repository that are not bundled here (ABM playbook, creative format taxonomy, influencer marketing). Read them upstream if needed: https://github.com/coreyhaines31/marketingskills

## This project

The app's own automation applies part of this system in code: `lib/automation/rules.ts` enforces the 20% step, the cooldown between budget changes and the daily budget cap, and `lib/ai/claude.ts` carries the principles in the AI system prompt.
