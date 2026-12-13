# Checks and their sources

Use this file when writing the findings. Each fix says where it usually is in Google Ads; menu names can differ. Never apply a fix yourself.

| # | Check | Flags when | Type of rule | Source | Minimal set? |
|---|---|---|---|---|---|
| A1 | Goal of the campaign | the Conversions column or the campaign goal holds page views, add to carts, sign-ups or other non-paying actions in a shop campaign | rule of thumb | bidding optimises for what is in the goal; a non-paying action makes "cheap conversions" that are not sales. How goals work: https://support.google.com/google-ads/answer/10995103 | no: needs file 3 or 7 |
| A2 | Two purchase actions | two purchase actions both in the Conversions column of the campaign | rule of thumb | a signal of double counting, not proof: only order IDs or a test purchase confirm it. An action only in All conv. is not in bidding | no: needs file 3 |
| B1 | Loss against break-even | ROAS below break-even ROAS with at least 10 mature results | formula + rule of thumb (the 10) | break-even ROAS = 1 / contribution margin (see below); with fewer results, chance swings the ROAS too much to call it a loss | yes, with margins |
| B2 | Below own target | ROAS below the campaign's own target ROAS | information | the target is what the advertiser asked Google for; it says nothing about profit | yes |
| C1 | Asset group, zero results | 1 to under 3 expected results: "review"; 3 or more: "pause candidate" | rule of thumb | with 1 expected result, zero happens by luck about 37% of the time; with 3, about 5% | yes |
| C2 | Asset group below break-even | ROAS below break-even: "loss-making" only with at least 10 mature results, otherwise "review" | rule of thumb (the 10) | same as B1 | yes, with margins |
| C3 | Ad strength | "Poor" or "Average" on an asset group that spends | rule of thumb | ad strength is Google's own rating of the assets; a weak rating on a spending group is worth fixing, not a reason to pause | yes |
| D1 | Product, zero results | as C1, per product | rule of thumb | as C1 | no: needs file 6 |
| D2 | Spend concentration | share of cost on the top 10% of products by cost | information only | no benchmark exists; no verdict | no: needs file 6 |
| E1 | Brand share | brand categories bring a share of conversions, a separate brand Search campaign exists, and the PMax campaign has no brand exclusion | question to test | brand exclusions exist for PMax: https://support.google.com/google-ads/answer/14505308 (page opened 2026-11-30). There is no benchmark for a "normal" brand share | no: needs files 4 and 1 |
| F1 | Channel split | always shown | information only | no benchmark; channel data in PMax is partial | no: needs file 5 |
| G1 | Final URL expansion | on, with no URL exclusions | finding to look at | the setting lets Google choose landing pages; without exclusions any page of the site can be used. Help page: no checked link (search the Google Ads help center for "final URL expansion") | no: needs file 7 |
| G2 | Landing pages without results | a page with spend and zero results by the C1 rule | rule of thumb | as C1 | no: needs landing page data |
| H1 | Overlap with Search | a search category equals (after lower-casing and collapsing spaces) a search term or keyword of a Search campaign; partial word matches are listed as "possible overlap, not counted" | question to check | categories group many queries, so a match does not prove double spend. Which campaign Google picks for the same query: no checked link (search the Google Ads help center for "Performance Max and Search campaigns") | no: needs files 4 and 8 |

Every number in the "Flags when" column has its source in the same row. A threshold without a source is not used.

## Break-even (same text as in the other skills of this repository)

A ROAS above the account average does not prove a campaign is profitable. Call a campaign or asset group profitable or loss-making only against business economics.

- Use contribution margin before ads, never gross margin. Contribution margin = (net revenue − cost of goods − shipping and fulfilment − payment fees − returns and discounts − other variable costs) / net revenue.
- Break-even ROAS = 1 / contribution margin. Example: 45% gross margin, 6% shipping, 2% payment fees and 2% returns give 35% contribution margin and break-even ROAS 2.86, not 2.22.
- Contribution after ads = conversion value × contribution margin − cost. Negative means loss-making in the period; that negative amount is the money at stake.
- Break-even cost per purchase = average purchase value × contribution margin. Use it for "expected results" in C1 when there is no target CPA.
- If the user gives only gross margin, ask for the other variable costs; if unknown, say the break-even is understated.
- Conversion value in Google Ads is what the tag reports (often revenue with tax or before refunds). Check the basis matches the margin, or state the assumption next to the result.

## Expected results (zero-results rule)

Expected results = cost / target cost per result. Use the user's positive target CPA, or the campaign's average purchase value × positive contribution margin. Skip the expected-result label if neither is available.

- Below 1 expected result: say nothing.
- 1 to under 3: "review". Show the spend; do not recommend pausing.
- 3 or more with zero results: "pause candidate". Check tracking first.
- This rule is for zero results only. A group with some results but a weak ROAS is judged by C2 (at least 10 results for "loss-making").

## Maturity

Treat the last N days of the period as immature, where N is the user's conversion lag (if unknown, say so and treat the last 7 days as possibly incomplete, rule of thumb). Without a mature-dates export, mark "loss-making" and "pause candidate" verdicts "(provisional)". An asset group whose spend falls mostly in the immature days, or that started in them, is "too early". Late conversions or adjustments may change the result.

## Fixes and where they usually are

| Finding | Next step | Where (usually; names can differ) |
|---|---|---|
| Wrong goal (A1) | set a campaign goal with the paying action only | campaign settings, Goals |
| Asset group "review" | keep it running, improve its assets, re-check with mature data or after it reaches 10 results; set a date to decide | the PMax campaign, Asset groups |
| Asset group "pause candidate" | check tracking, then pause or rebuild the group | the PMax campaign, Asset groups |
| Weak ad strength | add the missing asset types (headlines, descriptions, images, videos) | the asset group, Edit |
| Brand share (E1) | run a test: add a brand exclusion to the PMax campaign for a fixed period (for example 2 to 4 weeks), then compare total brand conversions and cost of PMax plus the brand Search campaign before and after | campaign settings, Brand exclusions |
| Final URL expansion (G1) | look at the landing pages the campaign used; add URL exclusions for pages that should not get traffic, or turn the setting off if only the chosen pages should be used | campaign settings, Final URL expansion / URL exclusions |
| Overlap (H1) | compare which campaign served the matched queries before changing anything | Search terms and the Performance Max search terms report |

## Limits of the reports

- The search categories export groups queries and may omit some terms. Use the separate Performance Max search terms report for individual queries where available. Do not infer cost by category from an export that has no cost column.
- Full data per channel: the channel report gives a split, not every metric.
- The grouped categories do not identify the query behind each conversion. Even query data cannot say whether the buyer would have clicked a brand Search ad instead.
