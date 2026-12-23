---
name: google-ads-pmax
description: >-
  Audit Google Ads Performance Max profit, asset groups, brand share, and URL expansion. Use when asked to audit a running PMax campaign. Do not use for campaign setup.
compatibility: "Works without any server: reads Google Ads exports and screenshots the user uploads."
license: MIT
metadata:
  author: Ryze AI
  version: "1.2.0"
---

# Google Ads Performance Max audit: Claude skill

## Step 1. Scope, files and mode

1. Ask only what is missing, in one message, and continue with what you get:
   - the main goal (purchases, leads) and whether conversion value is tracked;
   - the business margins (gross margin and other variable costs) or a target ROAS or CPA;
   - how long a click usually takes to become a conversion (conversion lag);
   - whether there is a separate brand Search campaign;
   - the brand name and the variants people search for (misspellings, brand plus product, names of more than one word), to find brand search categories;
   - whether the campaign runs on a product feed (a shop) or not.

   Default period: the last 30 complete days. If the conversion lag is longer than a day, the last days of the period are immature (see Step 4).
2. Depth follows the files:
   - Run every check in Step 4 that the attached files allow. Do not hold back a check the files support.
   - With only the minimal set (campaign row and asset groups), give the short report (Step 5) and list which extra file would add which check.
   - Ask for missing files only if the user wants the full audit; otherwise work with what is there.
3. Pick the mode:
   - If the user already attached exports, use them (Step 2). Do not ask for them again.
   - Else give the export list from Step 2 at once. Never wait for an answer before giving the manual list.
4. **No server, but the user wants live data.** Do not try to reach the data another way: no scripts, `curl`, API calls, browser automation or local database queries. Say that this skill works from exports and that you cannot read their account in this session, give the full export list from Step 2 with menu paths from `references/export-guide.md` and which check each file unlocks, and continue as soon as the first file arrives.

## Step 2. Export mode (works from the user's files)

Ask for these files, all for the same dates. Menu paths and column names are in `references/export-guide.md`.

| # | File | Columns the skill uses | Unlocks | Minimal set? |
|---|---|---|---|---|
| 1 | Campaigns (all types, all statuses) | Campaign, Campaign type, Status, Bid strategy type, Target ROAS or Target CPA, Budget, Cost, Conversions, Conv. value | B, and the brand Search campaign for E and H | yes |
| 2 | PMax asset groups | Asset group, Status, Ad strength, Cost, Conversions, Conv. value | C | yes |
| 3 | Campaigns by conversion action | Campaign, Conversion action, Conversions, All conv., Conv. value | A | no |
| 4 | PMax search categories (search terms insights) | Search category, Conversions, Conv. value | E, H | no |
| 5 | PMax channel report | Channel, Cost, Conversions, Conv. value | F | no |
| 6 | Products in the PMax campaign (shops only) | Item ID or Product title, Cost, Clicks, Conversions, Conv. value | D | no |
| 7 | Settings snapshot (screenshot or typed) | goal, final URL expansion, URL exclusions, brand exclusions | A, E, G | no |
| 8 | Search terms of the Search campaigns | Search term, Campaign, Cost, Conversions | H | no |
| 9 | Campaigns and asset groups, mature dates only (if the lag is longer than a day) | same as files 1 and 2 | final verdicts instead of provisional | no |
| 10 | Landing pages of the PMax campaign, if the account shows them | Landing page (or Final URL), Cost, Conversions, Conv. value | G in full | no |

- **Minimal set:** files 1 and 2. With them run B and C, give the short report and list the skipped checks with the file that would unlock each.
- Accept screenshots if an export is not possible, and say the audit is less complete.
- Read the files, check they cover the same dates, and note the currency.


## Step 4. Checks

Detailed rules, sources and fixes: `references/checks.md`. Run A first. If conversion data is unreliable, skip conversion-based verdicts. You can still describe spend and the settings you can see.

| Check | Needs | Minimal set? |
|---|---|---|
| A. Goals and value | files 3 and 7 | no |
| B. ROAS against break-even | file 1 + margins | yes |
| C. Asset groups | file 2 (+ margins) | yes |
| D. Products (shops) | file 6 | no |
| E. Brand share | files 4 and 1 (+ 7) | no |
| F. Channels | file 5 | no |
| G. Final URL expansion | file 7 (+ file 10) | no |
| H. Overlap with Search | files 4 and 8 | no |

**Maturity first.** Conversions arrive after the click. If the lag is N days and there is no mature-dates export, mark loss and "pause candidate" verdicts "(provisional)" and say the last N days are included. Show recorded profitability on the supplied data. Late conversions may add value. Refunds and conversion adjustments can also change the result.

**One set of money, counted once.** Asset groups, channels, products and search categories are breakdowns of the same campaign cost. Never add them to the campaign row or to each other across levels. The asset group rows must add up to the campaign row; if they do not, say so before any finding (removed groups, other dates).

**A. Goals and value.** Which conversion actions sit in the campaign's Conversions column (file 3) and which goal it bids on (file 7). An action seen only in All conv. is outside the reported Conversions total. Check custom goals before assuming a Secondary action cannot affect bidding. Page views, add to carts or sign-ups in the goal of a shop campaign mean it bids on the wrong thing. Two purchase actions in Conversions is a signal of double counting, not proof.


**B. ROAS against break-even.** Use contribution margin, never gross margin. Break-even ROAS = 1 / contribution margin. Contribution after ads = conversion value × contribution margin − cost. Show ROAS against the campaign's own target ROAS and, separately, against break-even. "Loss-making" needs at least 10 mature results (rule of thumb); with fewer it is "review". Check that conversion value and margin use the same revenue basis (tax and refunds). State any assumptions. Use break-even ROAS only with a positive margin and ROAS only with positive spend.


**C. Asset groups.** For each group: cost, conversions, value, ROAS, contribution after ads, ad strength.
- Zero results: expected results = cost / break-even cost per result (average conversion value of the campaign × contribution margin), or the user's target CPA. Below 1 expected: say nothing. 1 to under 3: "review". 3 or more with zero results: "pause candidate" (rule of thumb). Use a positive cost target. Check tracking and mature dates before making a decision.
- Results but ROAS below break-even: "loss-making" only with at least 10 mature results; with fewer it is "review", never "pause candidate".
- Ad strength "Poor" or "Average" on a group that spends: worth improving the assets (rule of thumb); not a reason to pause by itself.


**D. Products (shops).** Products with spend and zero results by the rule in C. Share of cost on the top 10% of products by cost: information only, no verdict.

**E. Brand share.** Brand categories = categories that contain the brand name or one of the variants the user named in Step 1. Without variants, match the brand name only and say that misspelled or longer brand searches may be missed. Brand share = their conversions / campaign conversions; if the categories total is below the campaign total (the report usually covers search traffic only), give the share against both totals and say which is which. Example: brand categories with 30 conversions, all categories 100 and the campaign 125 give a brand share of 30% of categorised conversions and 24% of all campaign conversions. If a separate brand Search campaign exists and the PMax campaign has no brand exclusion, the finding is "PMax may be taking brand conversions that the brand Search campaign could get: a question to test", with the numbers. It is never proof that PMax "steals" brand traffic or that the money is lost: some of those buyers may not have clicked a brand Search ad. Brand exclusions are available for PMax (link in `references/links.md`). The test: a brand exclusion in PMax for a fixed period, then compare total brand conversions and cost of both campaigns before and after.


**F. Channels.** Share of cost, conversions and value per channel. Use the split to describe delivery. Channel ROAS alone does not establish how much each channel adds.

**G. Final URL expansion.** If it is on and there are no URL exclusions, report it as a finding: Google may send traffic to pages the advertiser did not choose (blog posts, help pages, out-of-stock pages). If the landing pages report (file 10) is attached, pages with spend and zero results by the rule in C are candidates for URL exclusions. Without that data, the step is "look at the landing pages the campaign used, then decide on exclusions", not "turn it off".

**H. Overlap with Search.** Count a search category as overlap only if, after lower-casing and collapsing spaces, it equals a search term or a keyword of a Search campaign; name that campaign. A category that only shares some words with a term (for example "waterproof hiking shoes" against "hiking shoes") is "possible overlap, not counted": list it apart and keep it out of the overlap total. Categories group many queries, so a match is "overlap found, check which campaign served", not double spend. Use Google's account prioritization rules for context. A matching category alone cannot tell you which campaign served a specific auction.


## Rationalizations to reject

These are excuses for skipping or softening a finding, or for overstating one. If you catch yourself thinking one, stop.

- "The campaign is above its target ROAS, so it is fine": the target is what Google was asked for; profit is judged against break-even.
- "This asset group loses money, so pause it": with fewer than 10 results it is "review"; a few more sales can change the picture.
- "The groups cost 4,500 and the campaign 4,500, so 9,000 in total": the groups are a breakdown of the campaign.
- "A quarter of conversions are brand, so PMax steals brand": without a test it is a question, not proof.
- "There is no file for this, so I will skip it quietly": list it under "What was not checked" with the file that would unlock it.
- "The number looks plausible": every number comes from the data, with the formula shown once.

## Step 5. Report

Use this order and keep it short. With only the minimal set: points 1, 2, the top findings (at most 3) and point 5.

1. **Verdict:** one short paragraph: is the campaign profitable against break-even (ROAS, break-even ROAS, contribution after ads), the biggest issue, and what needs a look before scaling.
2. **Asset group table:** asset group, cost, conversions, value, ROAS, ad strength, verdict ("fine", "review", "pause candidate", "loss-making").
3. **Findings:** problem, evidence (numbers), confidence (confirmed / likely / question to test), exact next step and where it usually is in Google Ads.
4. **Information only:** channel split, top products share; no verdict.
5. **What was not checked,** and which file would unlock it. Say which data the report covers. Search categories group queries and may omit some terms. If the user needs individual queries or landing pages, point to Google's separate Performance Max report.
6. **Actions,** ranked by money at stake; checks that confirm a finding come before changes. Warn that bidding relearns for a while after a change.

Numbers:
- Observed numbers are exact: cost, conversions, value, ROAS, contribution. Show the formula once for any derived number.
- Recorded spend is not a saving. Estimates are an order of magnitude only ("about 300 USD in the period"). Never promise an exact saving or an exact gain.
- "Review" rows and questions to test stay outside any action total.

## Step 6. After the report

End with one short next step tied to the findings. Use the actual names and counts. Keep it out of the verdict, tables, and action list. Skip it if there is no concrete next step or if it would repeat what you did.

Before the closing line, if the task goes beyond this check, name the right skill once: `google-ads-search-terms` for Search campaign search terms, `google-ads-smart-bidding` for bid strategy and target settings, `google-ads-audit` for the whole account.

## If something is missing

- No margins or target: show ROAS and the campaign's own target, and say profit cannot be judged.
- No by-action file: say the goals could not be checked and the verdicts rest on trusting the Conversions column.
- No conversion value: judge on cost per result against the user's target CPA; ROAS checks are skipped.
- Not a shop: skip D.
- Several PMax campaigns: run the checks per campaign; never mix their asset groups.
