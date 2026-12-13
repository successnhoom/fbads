# Export guide

Checked: the menu paths below follow Google's help pages; they were not clicked through in a live account. Google changes menus.

Use the last 30 complete days everywhere. If the user's screen looks different, describe what the file must contain and name the help page on downloading reports from `links.md`.

## 1. Campaigns table (minimal set)

**Path:** Campaigns > Campaigns, date range set, "Columns" to add the missing ones, then Download > CSV.
**Columns the skill uses:** `Campaign`, `Campaign type`, `Status`, `Bid strategy type`, `Target CPA` and / or `Target ROAS`, `Budget`, `Cost`, `Clicks`, `Impr.`, `Conversions`, `Conv. value`, `Search impr. share`, `Search lost IS (budget)`, `Search lost IS (rank)`
**In the minimal set:** yes

Include paused campaigns that spent in the period. Help on downloading tables: https://support.google.com/google-ads/answer/2404176.

## 2. Conversions per campaign and per conversion action

**Path:** Insights and reports > Report editor, rows `Campaign` and `Conversion action`, metrics `Conversions`, `All conv.`, `Conv. value`; same dates. Or the Campaigns table with Segment > Conversions > Conversion action.
**In the minimal set:** no: unlocks check B

An action counts in a campaign's Conversions column only if it is in that campaign's goals. Help: https://support.google.com/google-ads/answer/4677036 (account-default goals) and https://support.google.com/google-ads/answer/9143218 (campaign-specific goals).

## 3. Bid strategy report

**Path:** Tools > Shared library > Bid strategies (portfolio strategies), and the Campaigns table with columns `Bid strategy`, `Bid strategy type` and the status shown under it. A screenshot is fine if the status does not export.
**Columns the skill uses:** `Campaign`, `Bid strategy` (name; a portfolio name shows which campaigns share it), `Bid strategy type`, `Status` (Eligible, Learning, Limited by budget, Misconfigured and so on), `Target`, `Last target change date` if shown, `Conversions`, `Conv. value`
**In the minimal set:** no: unlocks check E (status) and portfolio targets in check C

## 4. Change history

**Path:** Tools > Change history (or the "Change history" item in the left menu), same dates, filter to bid strategy, budget and campaign status changes, Download.
**Columns the skill uses:** date, campaign, what changed, old value, new value
**In the minimal set:** no: unlocks the change part of check E

Help: https://support.google.com/google-ads/answer/19888 (change history). Without this file, ask the user which targets, budgets or strategies changed in the period.

## 5. Mature dates

**File:** the campaigns table (file 1) again, for the period minus the conversion lag (for a lag of up to 5 days, the first 25 days of a 30-day period).
**In the minimal set:** no: turns provisional verdicts into firm ones

## Remove before upload

Nothing in these files is personal. Account IDs can be removed; the check does not need them.
