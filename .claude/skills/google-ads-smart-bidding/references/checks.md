# Checks and their sources

Use this file when writing the table and the actions. Each fix says where to make it. Never apply a fix yourself.

Google's help pages on Smart Bidding and on each strategy are listed in `links.md`; each page was opened on 2026-11-30 to confirm it exists, but no threshold was quoted from them. Until someone quotes a rule from them, every number below is a rule of thumb, and the report must call it that.

| # | Check | Fails when | Type of rule | Source or reason | Runs on the minimal set? |
|---|---|---|---|---|---|
| A1 | Volume for the strategy | fewer than 15 conversions of the bid-on goal in 30 days under any conversion-based strategy; 15 to 29 under Target CPA or Target ROAS | rule of thumb | with a handful of conversions a month the strategy cannot tell a good auction from a lucky one; Google publishes its own minimums per strategy and they have changed over time (Smart Bidding page in `links.md`) | yes |
| A2 | Portfolio volume | the portfolio total is below A1, even if one campaign looks fine | rule of thumb | a portfolio learns from all its campaigns together | no: needs file 3 |
| B1 | Mixed goals | a purchase campaign's Conversions column includes sign-ups, add-to-carts or page views | documented rule (how goals work) | the strategy bids on the actions in the campaign's goals: account-default goals and campaign-specific goals pages in `links.md` | no: needs file 2 |
| B2 | Separate goal | a campaign bids only on a non-purchase action | not a failure | judge it by cost per result against what one result is worth; never by ROAS | no: needs file 2 |
| C1 | Target below break-even | Target ROAS below 1 / contribution margin, now or earlier in the period | arithmetic | at that target Google is asked to buy sales whose contribution does not cover their ad cost | yes, for standard targets |
| C2 | Target near break-even | Target ROAS within about 10% above break-even | rule of thumb | there is no room to lower the target to buy volume | yes |
| C3 | Loss-making | contribution after ads below 0, with at least 10 results | arithmetic (verdict), rule of thumb (10 results) | with fewer results one order more or less flips the verdict; then it is "review" | yes |
| D1 | Count-based strategy with values | Maximize conversions on a campaign with purchase value, ROAS below break-even, 15 or more conversions | rule of thumb | the strategy ignores order value; a value-based strategy can aim at value instead (Maximize conversion value page in `links.md`) | yes |
| D2 | Manual CPC on a spending campaign | manual CPC with 15 or more conversions in 30 days | rule of thumb | enough data for a smart strategy test; a loss-making campaign needs its keywords or offer checked first | yes |
| E1 | Learning | status Learning, or a launch, strategy switch or large target change in the last 2 weeks | rule of thumb (2 weeks plus the conversion lag) | the strategy is still adjusting; reading it now judges the adjustment, not the setting | no: needs file 3 or 4 (or the user's word) |
| E2 | Large change | a target moved by more than about 20% at once, or the strategy switched | rule of thumb | large changes usually restart learning; smaller steps keep it steadier | no: needs file 4 |
| E3 | Misconfigured | status Misconfigured or a goal with no active conversion action | documented status | the strategy has nothing to aim at (Smart Bidding page in `links.md`) | no: needs file 3 |
| F1 | Budget limit | Search lost IS (budget) of 10% or more, or status Limited by budget | rule of thumb (10%) | below that, budget is rarely what holds the campaign back | yes |
| F2 | Budget step | a raise above 10% from exports | rule of thumb | exports do not show the return of the next dollar, so the first step is a small test | yes |
| G1 | Immature data | spend inside the last N days (N = conversion lag), or a campaign started then | rule of thumb (N from the user; 7 if unknown) | conversions for those clicks have not all arrived | yes |

Every number in the "Fails when" column has its source in the same row. A threshold without a source is not used.

## Break-even

Use contribution margin before ads, never gross margin.

- Contribution margin = (net revenue − cost of goods − shipping and fulfilment − payment fees − returns, discounts and other variable costs) / net revenue.
- Break-even ROAS = 1 / contribution margin. As a Target ROAS percentage: × 100.
- Contribution after ads = conversion value × contribution margin − cost. Negative means the campaign loses money in the period; that negative amount is its money at stake.
- Break-even cost per purchase = average order value × contribution margin. For leads: close rate × contribution per customer.
- Example: gross margin 45%, shipping 6%, payment fees 2%, returns and discounts 2% → 35% → break-even ROAS 2.86 (286%). From gross margin alone it would wrongly be 2.22.
- Conversion value is what the tag reports (often revenue with tax, before refunds). If the margin is a share of net revenue and the tag reports gross revenue, convert first or state the assumption next to the result.

## Statuses

Plain words for the status column of the bid strategy report. Exact Google wording can differ; if a status is not here, quote it and say you have no checked description for it.

| Status | Plain words | What to do |
|---|---|---|
| Eligible | runs normally | judge it by A to D; Eligible says nothing about volume or profit |
| Learning | adjusting after a launch or change | do not judge or change; read it about 2 weeks plus the conversion lag after learning ends |
| Limited by budget | the budget stops it from bidding on all the traffic it wants | check F: profitable → small budget test; loss-making → never raise |
| Limited (other reasons, for example by inventory or by a bid limit) | something other than budget caps it | say what caps it; more budget or a lower target may not help |
| Misconfigured | the strategy cannot work as set, for example no conversion action in its goal | fix the setting first; no other verdict until then |
| Paused or removed campaign | not running | no strategy advice; report recorded spend only |

## Which strategy to test (rule of thumb)

| Situation | Test |
|---|---|
| Purchases with values, 30 or more conversions, ROAS below break-even under Maximize conversions | Maximize conversion value with a target ROAS at or a little above break-even |
| Purchases with values, 15 to 29 conversions | Maximize conversion value without a target, or join a portfolio with similar campaigns |
| Fewer than 15 conversions | no target strategy; merge into a portfolio, cut the budget or pause as a test |
| Manual CPC, 15 or more conversions, profitable | Maximize conversions or conversion value; set a target only after 2 weeks of data on it |
| Manual CPC, loss-making | check keywords, search terms and offer first; then the test above |
| Target ROAS below break-even | raise the target to at least break-even, in steps of about 20% or less if the gap is large |
| Learning | nothing; wait |

Give each test with: what to change and where, what to watch (conversions, conversion value, ROAS against break-even, spend), and "then wait 2 weeks plus the conversion lag". Where Google Ads offers an experiment for the change, mention that a split test is an option; do not say it is required.

## Money at stake

- Loss-making campaigns: the negative contribution after ads.
- Campaigns that fit: none.
- Too early or learning: recorded spend, shown apart, never in a total.
- Separate goals without a known value per result: recorded spend, no verdict.
- Contributions are period numbers, not promised savings. Do not add them into one "saved" total.
