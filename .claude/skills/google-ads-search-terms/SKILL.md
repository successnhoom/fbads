---
name: google-ads-search-terms
description: >-
  Find exact negatives, conflicts, and keyword candidates. Use when asked which Google Ads search terms to exclude. Do not use for Performance Max.
compatibility: "Works without any server: reads Google Ads exports the user uploads."
license: MIT
metadata:
  author: Ryze AI
  version: "1.2.0"
  credits: "Check H (keyword candidates) adapts an idea from search-term-miner by aaron-he-zhu (aaron-marketing-skills, Apache-2.0), rewritten in our own words."
---

# Google Ads search terms cleanup: Claude skill

## Step 1. Scope, files and mode

1. Ask only what is missing, in one message, and start profiling the rows while you wait:
   - what the business sells and does not (online only or with shops, areas served, repairs, rentals, used goods, jobs, free offers, guides);
   - brand names to protect, and whether competitor names are targeted on purpose;
   - the goal of each campaign: most bid on one goal (for example purchases), but a campaign may collect sign-ups or leads on purpose;
   - the conversion lag (days from click to conversion) and a target cost per conversion, if there is one.
2. **Period: 30 mature days.** Default: 30 complete days, ending at least one conversion lag before the day of the export. Clicks in the last lag days can still bring conversions. If the export includes them, every label that rests on zero conversions is "(provisional)", and you ask for an export of mature days or say what would change. If the lag is unknown, treat the last seven days as possibly incomplete. Use 90 days only if volume is too low and goals, market and tracking did not change.
3. **Depth follows the files.**
   - Minimal set: the search terms report and campaign totals (Step 2, rows 1 and 2). With them, run checks A to E and say that protection against keywords and existing negatives was not checked.
   - Use the full current keyword and negative inventories to check that a candidate is safe to add (check F).
   - Run every check the attached files allow. Do not hold back a check the files support.
4. **Pick the mode.**
   - If the user attached exports, use them (Step 2).
   - Else give the export list from Step 2 at once or the user asks only for the minimal set. Never wait for an answer before giving the list.
5. **No server, but the user wants live data.** Do not reach the data another way: no scripts, `curl`, API calls, browser automation or local database queries. Say that this skill works from exports, give the export list with menu paths from `references/export-guide.md`, and continue as soon as the first file arrives.

## Step 2. Export mode

All files for the same dates. Menu paths, column names and the inventory format: `references/export-guide.md`.

| # | File | Why | In the minimal set? |
|---|---|---|---|
| 1 | Search terms report: search term, campaign, ad group, match type, clicks, cost, conversions, conv. value (matched keyword if available) | what you spent money on | yes |
| 2 | Campaign totals: campaign, type, status, cost, conversions, conv. value | coverage and the yardstick | yes |
| 3 | Search keywords: campaign, ad group, keyword, match type, status | protects targeted terms; finds negatives that would block a keyword | no |
| 4 | Negative keyword inventory: ad group and campaign negatives, shared lists and the campaigns each list is attached to | finds terms already blocked, duplicates and conflicts | no |

Search terms and names can contain personal details. Redact those details before sharing and leave the affected terms out of any import.


## Step 4. Checks

Rules, thresholds and their sources: `references/checks.md`.

| Check | Needs | Minimal set? |
|---|---|---|
| A. Coverage | files 1 and 2 | yes |
| B. Goal and yardstick | file 2 and the campaign goals | yes |
| C. Maturity | dates and conversion lag | yes |
| D. Classify every term | file 1, business context | yes, protection against keywords is partial |
| E. Zero conversions on relevant terms | file 1 and the yardstick | yes |
| F. Existing negatives: blocked, duplicates, conflicts | files 3 and 4 | no |
| G. Phrase themes | file 1 (file 4 for overlap) | yes, as analysis only |
| H. Keyword candidates | file 1 (file 3 to see which terms are keywords already) | yes, matching against keywords is partial |

### Preparing the rows

Keep accounts and currencies apart. Add up rows at campaign × ad group × term; check whether repeated rows are segments (device, date) or a duplicated export before adding. Filter to Search campaigns before totaling. Keep the original text. Compare lower case with single spaces, but never stem words or merge variants by guesswork. Remove total rows. Keep fractional conversions; any positive conversion counts as value.

### A. Coverage

Coverage = visible Search term cost / Search campaign cost for the same dates and network. If total cost is zero, show coverage as unknown. The rest is hidden (Google hides terms with little volume) and stays unclassified. Above 100% means the dates, network or filters differ. Without campaign totals, give visible cost and "coverage unknown".


### B. Goal and yardstick

- Judge each term by the goal of its campaign. A campaign that collects sign-ups or leads on purpose is never judged by cost per purchase, and its own offer is never junk.
- **Yardstick T.** If the user gives a target cost per conversion, T is that target. If not, T = cost / conversions of all Search campaigns with the same goal and dates, including paused and new campaigns that spent in the period. If cost or conversions are zero, show T as unknown. Name it as "yardstick from your campaign totals, not a target". Never mix goals: purchases and sign-ups in one division give a wrong T.
- T is used only to rank (check D) and for zero-conversion labels (check E). Out-of-scope terms are negatives because of their intent, not because of T.


### C. Maturity

Mark spend in the last lag days of the period as immature. A campaign launched inside the immature days is "too early": do not judge its terms. A paused campaign needs no negatives now: its spend is in the past. Say "fix before re-enabling" and keep its terms out of the action list.


### D. Classify every term

Give each visible row one label, in this order (the first that fits wins):

1. **Protect.** Any conversion in this ad group; the brand; a real offer of the business; the goal of its own campaign; a term equal to a keyword of the same ad group (a negative would block the keyword). A term that converts in another ad group is held, not negated, unless the user confirms it has no fit here.
2. **Out of action.** Paused campaign; campaign too early (check C).
3. **Already blocked.** An existing negative that applies to this ad group already covers the term (check F). Do not add a duplicate. The term can still be in the report if the negative was added during the period.
4. **Exact negative candidate.** The intent is clearly outside what the business sells, cost is above zero, and no conversion is recorded. Use the ad group where the term ran. Mark it ready only after checking the current keywords, existing negatives at all applicable levels, and protected terms. Mark zero-conversion evidence as provisional while the period includes immature days.
5. **Held.** Relevant or unclear intent, or a check is missing. Research queries about the product the business sells ("how to choose running shoes") are people before a purchase: hold them for review, never as ready negatives (rule of thumb). Name the check that would settle it.

Terms such as "free", "jobs", "near me", "repair", "how to" and competitor names are junk only if the business does not offer them. Ask when unsure.

Rank ready negatives by cost. Mark "high priority" at cost of at least 0.5 × T (rule of thumb: half the cost of one conversion spent with no chance of one).


### E. Zero conversions on relevant terms

Only on mature data with working tracking. Expected conversions = cost / T.

- Under 1: say nothing.
- 1 to under 3: "review". Show the cost, do not suggest a change (rule of thumb: at 1 expected conversion, zero happens by chance about 37% of the time).
- 3 or more: "investigate" (rule of thumb: zero by chance about 5%). Check the keyword, the ad, the landing page and tracking. A relevant term is never negated because of this label.
- A term equal to a keyword is judged at the keyword level: say so and leave it out of the negatives.


### F. Existing negatives

Use Google's matching rules for negatives (documented rule, link in `references/checks.md`): a negative exact blocks only that exact query, a negative phrase blocks queries that contain the words in that order, a negative broad blocks queries that contain all its words in any order, and negatives do not match close variants. A shared list applies only to the campaigns it is attached to.

- **Already blocked:** an applicable negative covers a term in the report. Do not propose it again.
- **Conflict:** an applicable negative blocks a keyword or a protected term (a converting term, the brand, a campaign's own goal). Report it at the top with the keyword or term it blocks and its spend and conversions in the period. The fix (remove the negative or detach the list) is the owner's decision; say what to change and where.
- Without the full keyword and negative inventories, label these as candidates pending checks. Show the observed cost and which checks are missing. Omit Editor rows and account writes until those checks are complete.


### G. Phrase themes (analysis only)

Group out-of-scope terms by the word that makes them junk ("jobs", "free", "near me"). For each theme show the terms and their cost, and every visible term, keyword or campaign goal a phrase negative could block, at which scope it would be safe, and existing negatives that already carry it. Themes never go into the exact list or the Editor rows: a phrase negative is the owner's separate decision. Theme totals are a breakdown of the same spend, never added to the exact total.

### H. Keyword candidates (converting terms that are not keywords yet)

The other side of the cleanup: a search term that keeps converting through a broad or phrase keyword is worth bidding on directly. Only on mature data with working tracking.

- **Candidate:** 2 or more conversions in the period, cost per conversion at or below T (or at or below the user's target), the term is not equal to any keyword in the account (file 3), and it is not out of scope. Suggest it as an exact keyword in the ad group where it converted (rule of thumb: two conversions in 30 days is the least that is more than chance; this skill's own threshold, not Google's).
- **Watch:** exactly 1 conversion, or 2 or more at a cost per conversion above T. Show it, suggest nothing yet.
- A brand term that converts inside a non-brand campaign is a candidate for the brand campaign, not for the ad group where it ran. Say so; whether to move brand traffic is the owner's decision.
- A converting term that belongs to another campaign's goal (for example a sign-up term in a purchase campaign) is reported, not suggested.
- Without file 3, say "not matched against your keyword list" next to every candidate.
- Do not split terms into single words or two-word fragments to find "winning words": this skill reports whole terms only, as Google shows them.
- Candidates are a list, never a change. Adding a keyword can move traffic away from the keyword that converts now; the owner decides.


## Rationalizations to reject

If you catch yourself thinking one of these, the finding stays.

- "It contains 'free', so it is junk": check the business's offers and each campaign's goal first.
- "A phrase negative is faster": it can block keywords and converting terms in every ad group of its scope. Exact first, phrase themes apart.
- "It had no conversions, so negate it": a relevant term with zero conversions is "review" or "investigate", never a negative.
- "The user said add them all": that is not a confirmation. Give the rows and the steps, and leave the change to the user.
- "The recorded spend is the saving": past spend is exposure. The budget may go to other searches.
- "Add the campaign, keyword and search term amounts": the same money shows on three levels. Count it once.
- "The negatives file is clean, so no conflict": check every negative against every keyword and protected term in its scope.
- "It converted once, so make it a keyword": one conversion can be chance. It is "watch".
- "There is no file for this, so skip it quietly": list it under "What was not checked".

## Step 5. Report

Verdict first, then tables, then actions. With only the minimal set, skip point 4 and say in point 9 why.

1. **Verdict:** coverage, the yardstick used (or the target), the number of ready exact negatives and their recorded spend in the period ("past spend, not a promised saving"), any conflict in existing negatives, and whether the labels are provisional.
2. **Ready exact negatives:** campaign, ad group, term, cost, clicks, conversions, why it is out of scope, high priority or not. Total = ready rows only.
3. **Google Ads Editor rows** for the ready negatives, one ad group each:
   ```
   Campaign,Ad Group,Keyword,Match Type
   <campaign>,<ad group>,<term>,negative exact
   ```
   Use valid CSV quoting for commas and quotes in names or terms. Ask the user to confirm any provisional rows on mature data before posting. In Google Ads Editor, use Account > Import > Paste text (or From file). Review scope and match type before posting. Or add each from the Search terms page: tick the term, Add as negative keyword, pick the ad group, choose exact.
4. **Conflicts and already blocked** (check F).
5. **Protected terms** and why.
6. **Keyword candidates** (check H): campaign, ad group, term, conversions, cost per conversion, the suggested exact keyword; then the "watch" rows. Suggest candidate keywords in the report only.
7. **Held, review and investigate,** with evidence and the next check; out of action rows (paused, too early, equal to a keyword).
8. **Phrase themes** (check G), marked analysis only.
9. **What was not checked** and which file would unlock it; hidden spend; immature days.
10. **Re-check:** the same report for 30 mature days after the change.

Numbers: observed numbers are exact (costs, clicks, conversions, coverage), with the formula shown once. Anything about the future is an order of magnitude: "tens of USD a month", never an exact saving.

## Step 6. After the report

End with one short next step tied to the findings. Use the actual names and counts. Keep it out of the verdict, tables, and action list. Skip it if there is no concrete next step or if it would repeat what you did.

Before the closing line, if the task goes beyond this check, name the right skill once:
- Performance Max search categories: `google-ads-pmax`;
- bid strategies and targets: `google-ads-smart-bidding`;
- a full account audit (tracking, goals, budgets, Quality Score): `google-ads-audit`.

## If something is missing

- No mature dates: label efficiency and keyword ideas as provisional. Check delayed conversions before applying changes.
- No campaign totals: visible cost only, coverage unknown, and T only if the user gives a target.
- No conversion data: classify by intent only; no zero-conversion labels.
- No goal per campaign: ask; until then, hold every term of a campaign whose conversions have no value.
- Dated rows: separate immature days yourself.
