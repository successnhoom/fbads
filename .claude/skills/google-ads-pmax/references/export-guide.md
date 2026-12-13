# Export guide

The menu paths below were written from memory and from Google's help pages as read in earlier sessions, not clicked through in a live account; Google renames menus often. Write each path to the user as "usually under ..., names can differ". If their screen looks different, describe what the file must contain.

Use the same dates in every file: the last 30 complete days, or 90 days if the campaign has fewer than 30 conversions a month. In each Google Ads table, set the date range, show all statuses, then use the download icon above the table and choose CSV. Help on downloading tables: https://support.google.com/google-ads/answer/2404176.

## 1. Campaigns

**Path:** usually Campaigns, the campaigns table, all campaign types (the brand Search campaign is needed for checks E and H)
**Columns:** `Campaign`, `Campaign type`, `Status`, `Bid strategy type`, `Target ROAS` or `Target CPA`, `Budget`, `Cost`, `Clicks`, `Impr.`, `Conversions`, `Conv. value`
**Minimal set:** yes

## 2. Asset groups

**Path:** usually the PMax campaign, then Asset groups, table view, download
**Columns:** `Asset group`, `Status`, `Ad strength`, `Cost`, `Conversions`, `Conv. value`
**Minimal set:** yes

Check that the rows add up to the campaign row. A removed asset group still spent in the period: show all statuses.

## 3. Campaigns by conversion action

**Path:** usually the campaigns table, segment icon, Conversions, Conversion action
**Columns:** `Campaign`, `Conversion action`, `Conversions`, `All conv.`, `Conv. value` (cost stays empty with this segment; that is normal)
**Unlocks:** check A

## 4. Search categories (search terms insights)

**Path:** usually the PMax campaign, Insights, a search terms insights card or table, download. The name and place of this report changed more than once; it can differ in the user's account
**Columns:** `Search category`, `Conversions`, `Conv. value`. As far as we know, this report does not show cost per category
**Unlocks:** checks E and H

The categories usually cover search traffic only, so their total conversions can be lower than the campaign's.

## 5. Channels

**Path:** usually the PMax campaign, then a channel performance report under Insights and reports; names can differ
**Columns:** `Channel`, `Cost`, `Conversions`, `Conv. value` (whatever the report offers)
**Unlocks:** check F (information only)

## 6. Products (shops only)

**Path:** usually the PMax campaign, Products or Listing groups, table view, download
**Columns:** `Item ID` or `Product title`, `Cost`, `Clicks`, `Conversions`, `Conv. value`
**Unlocks:** check D

## 7. Settings snapshot

**What:** a screenshot or a typed list of the campaign settings: the conversion goal (account goals or campaign-specific), final URL expansion (on or off), URL exclusions, brand exclusions, budget and bid strategy
**Path:** usually the PMax campaign, Settings
**Unlocks:** checks A, E and G

## 8. Search terms of the Search campaigns

**Path:** usually Insights and reports, Search terms, for the Search campaigns
**Columns:** `Search term`, `Campaign`, `Cost`, `Conversions`, `Conv. value`
**Unlocks:** check H

## 9. Mature dates (if the conversion lag is longer than a day)

Files 1 and 2 again, with the end date moved back by the lag. They make "loss-making" and "pause candidate" final instead of provisional.

## 10. Landing pages (for check G)

In the Search terms report, select **Search terms and landing pages for Performance Max** when available. Export the landing page or final URL, cost, conversions, and conversion value. Use matching dates and filters when comparing these rows with campaign totals.

Google Ads help: https://support.google.com/google-ads/answer/16327396
