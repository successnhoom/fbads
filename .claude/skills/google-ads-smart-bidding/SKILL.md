---
name: google-ads-smart-bidding
description: >-
  Check Google Ads bid strategies, conversion volume, and targets. Use when asked if Smart Bidding, budgets, or targets fit. Do not use for a full account audit.
compatibility: "Works without any server: reads Google Ads CSV exports and screenshots the user uploads."
license: MIT
metadata:
  author: Ryze AI
  version: "1.2.0"
  credits: "The starting-target rule in check H adapts an idea from bid-strategy-planner by aaron-he-zhu (aaron-marketing-skills, Apache-2.0), rewritten in our own words."
---

# Google Ads Smart Bidding check: Claude skill

## Step 1. Scope, files and mode

1. Ask only what is missing, in one message, and continue with what you get:
   - what pays for the business (purchase, lead, booked call) and which campaigns are meant for something else (newsletter sign-ups, app installs);
   - the margins, to get break-even (see "Break-even" in Step 4): gross margin and other variable costs as a share of revenue, or a contribution margin, or a target ROAS or CPA the business already uses;
   - how long a click usually takes to become a conversion (conversion lag);
   - any target, budget or strategy change in the last 30 days, if there is no change history file.

   Default period: the last 30 complete days. If the user does not know the lag, treat the last 7 days as possibly incomplete (rule of thumb) and say so.
2. Depth follows the files:
   - Run every check in Step 4 that the attached files allow.
   - With only the minimal set (file 1 in Step 2), give the short report (Step 5) and list which extra file would add which check.
   - Ask for missing files only if the user wants the full check; otherwise work with what is there.
3. Pick the mode:
   - If the user already attached exports, use them (Step 2).
   - Else ask for the files in Step 2 at once. Never wait for an answer before giving the list.
4. **No server, but the user wants live data.** Do not try to reach the data another way: no scripts, `curl`, API calls, browser automation or local database queries. Say that this skill works from exports, give the export list from Step 2 with menu paths from `references/export-guide.md`, and continue as soon as the first file arrives.

## Step 2. Export mode (works from the user's files)

All files for the same period. Exact menu paths and column names are in `references/export-guide.md`.

| # | File | Why | In the minimal set? |
|---|---|---|---|
| 1 | Campaigns table: Campaign, Campaign type, Status, Bid strategy type, Target CPA / Target ROAS, Budget, Cost, Conversions, Conv. value, Search lost IS (budget), Search lost IS (rank) | strategy, volume, actual against target and break-even, budget limits | yes |
| 2 | Conversions per campaign and per conversion action, with Conversions and All conv. | which actions each strategy bids on | no |
| 3 | Bid strategy report: strategy name (portfolio or standard), type, status (Eligible, Learning, Limited by budget, Misconfigured and so on), target, conversions, value | status and portfolio targets | no |
| 4 | Change history for the period, filtered to bid strategy, target and budget changes | changes that restart learning or split the period | no |
| 5 | The campaigns table again for mature dates only (period minus the conversion lag) | firm verdicts instead of provisional ones | no |
| 6 | Campaigns by week, last 8 to 12 weeks: Campaign, Week, Cost, Conversions, Conv. value | checks a starting target against the weekly median (check H) | no |

- **Minimal set:** file 1. With it, run checks A, C, D, F and G as far as the columns allow, give the short report and list what files 2 to 6 would add.
- Status and targets can also come as a screenshot of the bid strategy column or of Tools > Bid strategies.


## Step 4. Checks

Detailed evidence, wording and sources: `references/checks.md`.

**Maturity first.** Conversions arrive after the click. The last N days of the period are immature, where N is the user's conversion lag in days (if the user gives a range such as 1 to 5 days, use its upper end, here N = 5; if unknown, 7, rule of thumb). With only whole-period files, mark every verdict on a campaign with conversions "(provisional)", say that the last N days are included, and ask for file 5. A campaign that started inside the last N days is "too early", whatever its numbers.

**One yardstick per campaign, chosen before judging.** ROAS for campaigns that bid on purchases with tracked value, when margins are known. Cost per result for lead or sign-up campaigns and for purchases without usable value. Never judge a campaign that bids on sign-ups by ROAS: its value is 0 because sign-ups carry no value, not because it fails.

**Break-even.** Contribution margin = (net revenue − cost of goods − shipping and fulfilment − payment fees − returns, discounts and other variable costs) / net revenue. With a positive contribution margin, break-even ROAS = 1 / contribution margin. A zero or negative margin gives no positive break-even ROAS. Example: 45% gross margin minus 6% shipping, 2% fees and 2% returns gives 35% and break-even ROAS 2.86 (286%), not 1 / 0.45 = 2.22. If only gross margin is known, say break-even is understated. Contribution after ads = conversion value × contribution margin − cost. Before calling a campaign loss-making, state the assumption that conversion value and margin use the same revenue basis (tax, refunds).

| Check | Needs | Runs on the minimal set? |
|---|---|---|
| A. Enough conversions for the strategy | file 1 | yes |
| B. What the strategy bids on | file 2 | no |
| C. Target against actual and against break-even | file 1 (file 3 for portfolio targets) | yes, for standard targets |
| D. Strategy against the data it has | file 1 | yes |
| E. Status and recent changes | files 3 and 4 | no (ask the user about changes) |
| F. Budget limits | file 1 | yes |
| G. Maturity | file 1 and the lag (file 5 for firm verdicts) | yes |
| H. Starting target for a test | file 1 and break-even (file 6 to check it against the weekly median) | yes, without the median check |

### A. Enough conversions

Count conversions of the goal the strategy bids on, over the last 30 days (rule of thumb thresholds, see `references/checks.md` row A1):
- fewer than 15: too little for any conversion-based strategy to learn from;
- 15 to 29: enough for Maximize conversions or Maximize conversion value without a target, thin for a Target CPA or Target ROAS;
- 30 or more: enough for a target.

A portfolio strategy learns from all its campaigns together: judge its total, and name the campaigns in it. Say which count you used and whether it is provisional.


### B. What the strategy bids on

From file 2: the actions in each campaign's Conversions column are the ones its strategy bids on (account-default goals or a campaign-specific goal). Actions seen only in All conv. are not bid on.
- A campaign whose Conversions mix purchases with sign-ups, add-to-carts or page views bids on the cheap action: flag it, with the share of each action.
- A campaign that bids only on another action (for example newsletter sign-ups through its own goal) is a separate goal, not an error. Judge it by its cost per result against what one result is worth to the business; if the user does not know, ask, and give no verdict.
- A second purchase action seen only in All conv. is outside the reported Conversions total. Check custom goals before assuming a Secondary action cannot affect bidding.


### C. Target against actual and against break-even

For each campaign with a target: actual ROAS = conversion value / cost (or actual CPA = cost / conversions). Show actual against its own target and, separately, against break-even.
- **Target ROAS below break-even** (now or earlier in the period, from file 4): the target is below the business threshold. Use actual ROAS to judge recorded results.
- Target just above break-even (within about 10%, rule of thumb): fine, but no room for a lower target.
- Actual far below its target with status Eligible for weeks: the target is not being met; check volume (A) and goals (B) before blaming the target.
- The "loss-making" verdict and its amount use break-even only, never the target. It needs at least 10 results (rule of thumb); with fewer the campaign is "review".


### D. Strategy against the data it has

- **Maximize conversions on a campaign with purchase values:** the strategy treats a 40 USD order like a 400 USD one. If its ROAS is below break-even, or values differ a lot between orders, suggest a test of Maximize conversion value, with a target ROAS at or above break-even once check A allows a target. Not for campaigns under 15 conversions.
- **Manual CPC on a spending campaign** with 15 or more conversions in 30 days: a candidate to test a smart strategy. If the campaign loses money, check the keywords, product, and offer before testing a different strategy.
- **A paused campaign:** no strategy advice. Report its recorded spend and leave it.
- **Too few conversions (A) under a smart strategy:** options are to merge it into a portfolio with similar campaigns, to cut the budget while the data grows, or to pause it as a test. Never suggest a target strategy there.


### E. Status and recent changes

Name each status from file 3 in plain words (`references/checks.md`, table "Statuses"):
- **Learning:** the strategy is adjusting after a launch or change. Do not judge it, do not change it again. Wait until learning ends, then about 2 weeks plus the conversion lag (rule of thumb), then read it.
- **Limited by budget:** see check F.
- **Misconfigured** (for example no conversion action in the goal): bidding has nothing to aim at; fix the goal first.
- **Limited by inventory** or other limits: say what the status means, and that a lower target or more budget may not help.
- **Eligible** means it runs; it does not mean it has enough data or meets its target.

From file 4: a target, strategy or budget change inside the period splits it. Say which days ran on which setting, and that a whole-period number mixes both. A target change larger than about 20% at once, or a strategy switch, usually restarts learning (rule of thumb). Changes within the last 2 weeks: too early to judge the new setting.


### F. Budget limits

Search lost IS (budget) of 10% or more (Search campaigns only; for other campaign types use only the status Limited by budget), or status Limited by budget (rule of thumb):
- on a campaign profitable against break-even: a candidate for more budget. From exports, marginal return is unknown, so the step is a test of at most 10% (rule of thumb), then wait 2 weeks plus the conversion lag;
- on a loss-making campaign: never raise the budget. More budget buys more of the same loss;
- on a Target ROAS or Target CPA campaign: the target and the budget fight each other; name both and say the budget limit makes the target harder to read;
- if a budget cut in file 4 matches the start of the limit, say so.


### G. Maturity

List immature spend separately. A campaign launched within the conversion lag, or still learning, is "too early": show its spend outside every total and give no verdict.


### H. Starting target for a test

Only when an action in the report is "test Target CPA" or "test Target ROAS" and check A allows a target (30 or more conversions of the bid-on goal in 30 days). With fewer, give no target number: the test is a strategy without a target, or no test.

- **Target CPA:** start from what the campaign already achieves: starting tCPA = its cost per conversion over the last 30 mature days × 1.0 to 1.1 (rule of thumb). A target the campaign has never reached makes the strategy hold back delivery.
- **Target ROAS:** the same idea the other way round: starting tROAS = its actual ROAS over the last 30 mature days ÷ 1.0 to 1.1 (rule of thumb), and never below break-even ROAS.
- **Below break-even now:** if actual ROAS is below break-even (or actual CPA above break-even CPA), history gives no safe start. The starting target is break-even or a little above it; say plainly that volume will likely drop, and that the loss may come from keywords, products or offers that a target does not fix.
- **Weekly median:** with file 6, compare the 30-day figure with the median of the weekly cost per conversion (or weekly ROAS) over the last 8 to 12 weeks. If the weekly median shows worse performance, use it as the starting point. Keep Target ROAS at or above break-even and Target CPA at or below break-even CPA when it is known. If the median fails those limits, say history gives no safe start. Without file 6, say "not checked against the weekly median" and name the file.
- Show the formula with the campaign's own numbers, label it a test, and add: "then wait 2 weeks plus the conversion lag before judging or changing again". Never promise what the target will deliver.


## Rationalizations to reject

If you catch yourself thinking one of these, the finding stays.

- "It is Limited by budget, so give it more budget": only if it is profitable against break-even.
- "Its cost per purchase is below the account average, so it is fine": the average itself may lose money. Judge by break-even.
- "The status says Eligible": status is not volume and not profit.
- "It has zero sales, the strategy failed": check if it is learning or immature first.
- "ROAS is 0, cut it": a sign-up campaign has no value by design. Judge it by cost per sign-up.
- "Switch everything to Target ROAS": a target needs volume (check A) and a margin to set it from.
- "Google recommends it": a recommendation is not evidence. Check the data.
- "The target is met, so it is profitable": the target can sit below break-even.
- "Set the target where we want to be": a target the campaign has never reached holds back delivery. Start from what it achieves (check H).
- "There is no file for this, so I will skip it quietly": list it under "Not checked" with the file that would unlock it.

## Step 5. Report

Use this order, short. With only the minimal set: points 1, 2, the top 3 actions and point 5.

1. **Verdict:** one short paragraph. How much recorded spend runs on smart strategies, which campaigns fit and which do not, the biggest problem, whether verdicts are provisional.
2. **Table, one row per campaign:** strategy (and portfolio), conversions in 30 days, target, actual (ROAS or cost per result), break-even, status, verdict (fits / test a change / too little data / too early / separate goal / paused). Recorded cost and contribution after ads may be extra columns.
3. **Ranked actions,** biggest money at stake first (negative contribution for loss-making campaigns, recorded spend for other problems). Rank losses first. Put possible growth tests after fixes, without calling their spend a loss. Each action is a test: what to change, where (campaign Settings > Bidding, or Tools > Bid strategies for a portfolio), what to watch, and "then wait 2 weeks plus the conversion lag before judging or changing again". One change per campaign at a time. Say which actions are provisional and what must be confirmed first.
4. **Do not change now:** campaigns in learning or too early, and why.
5. **Not checked,** and which file would unlock it.

Numbers:
- Observed numbers are exact: cost, conversions, value, ROAS, contribution. Show each formula once.
- Estimates are an order of magnitude only ("hundreds of USD a month"). Never promise an exact gain or saving.
- Do not add contributions of different campaigns into one "money saved" total.

## Step 6. After the report

End with one short next step tied to the findings. Use the actual names and counts. Keep it out of the verdict, tables, and action list. Skip it if there is no concrete next step or if it would repeat what you did.

Before the closing line, if the task goes beyond this check, name the skill once:
- search terms that waste spend, or a loss-making Search campaign whose keywords need a look: `google-ads-search-terms`;
- Performance Max asset groups, search categories or brand traffic: `google-ads-pmax` in the same repository;
- the whole account (tracking, wasted spend, budgets, Quality Score): `google-ads-audit` in the same repository.

## If something is missing

- No margins: show ROAS against each campaign's own target only, say profit cannot be judged, and ask for margins.
- No conversion lag: treat the last 7 days as possibly incomplete (rule of thumb).
- No change history: ask the user about changes; without an answer, say whole-period numbers may mix two settings.
- Lead businesses: use cost per lead against the value of a lead (close rate × contribution per customer); without it, compare with the user's target CPA only.
