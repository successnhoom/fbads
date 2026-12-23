---
name: google-ads-pipeboard-launch
description: Use when creating, launching, pausing or troubleshooting Google Ads campaigns through the Pipeboard Google Ads MCP server (google-ads.mcp.pipeboard.co) or this project's lib/google client — Search campaign build order, micros, language and location targeting, bidding choice by objective, cleanup after a failed build, billing checks, and the errors seen on the live service.
---

# Launching Google Ads through Pipeboard

Written for this project from live calls on 2026-12-23 (76 tools). Code: `lib/google/client.ts`, `lib/google/plan.ts`, screens at `/google`. Same Pipeboard API token as Meta; endpoint `https://google-ads.mcp.pipeboard.co/` (JSON-RPC `tools/call`, Bearer token).

## Rules

- Create everything PAUSED, enable the campaign as the last step, and only after the user confirmed the daily budget. A Google campaign has no end date unless one is set, so it spends until paused.
- Money is in micros: 1 THB = 1,000,000. `budget_amount_micros` is per day.
- Before launching, call `get_google_ads_billing_status`. `spending_limit_type: FINITE` with `remaining: 0` means the prepaid balance is used up and nothing will serve until the user tops up in Google Ads.
- If any step after campaign creation fails, remove the campaign so no half-built campaign is left behind.
- Run ad text and keywords through `checkPolicy` (`lib/policy/rules.ts`). Never work around a disapproval by respelling words.

## Search campaign build order (verified end to end)

1. `create_google_ads_campaign`: `advertising_channel_type: SEARCH`, `status: PAUSED`, `geo_target_country_code: "TH"`, search partners and display network off.
2. `set_google_ads_language_targeting`: `["1044", "1000"]` (Thai, English). IDs are not guessable; look others up with GAQL on `language_constant`.
3. Optional `set_google_ads_geo_targeting` with `location_names` + `country_code: "TH"`. This ADDS locations; the country criterion from step 1 stays. Remove it with `execute_google_ads_mutate`, `resource_type: campaignCriteria`, `remove: customers/{cid}/campaignCriteria/{campaignId}~2764`, or the campaign still targets all of Thailand.
4. `create_google_ads_ad_group`: `type: SEARCH_STANDARD`, `status: ENABLED` (the paused campaign keeps it from serving).
5. `add_google_ads_keywords`: `[{ text, match_type }]`. Check `total_created` and `errors`; partial failure is normal.
6. `add_google_ads_negative_keywords` at campaign level.
7. `create_google_ads_responsive_search_ad`: 3 to 15 headlines (30 chars), 2 to 4 descriptions (90 chars), `final_urls`. Limits count every code point, Thai marks included.
8. Repeat 4 to 7 for each ad group: one search intent per group, so keywords and ad text match (ad relevance is a Quality Score component).
9. `create_google_ads_callout` with `campaign_id` for each callout (25 chars). Treat failures as warnings.
10. `enable_google_ads_campaign` only if the user asked to go live.

Remove a campaign: `execute_google_ads_mutate`, `resource_type: campaigns`, `operations: [{ remove: "customers/{cid}/campaigns/{id}" }]`. `execute_google_ads_mutate` also takes `validate_only: true` for a dry run.

## Bidding by objective

| User wants | `bidding_strategy_type` | Note |
|---|---|---|
| Most clicks (affiliate links, no conversion tracking) | `TARGET_SPEND` | This is "Maximize clicks" |
| Sales or leads | `MAXIMIZE_CONVERSIONS` | Only with working conversion tracking on the landing page; otherwise it optimises toward nothing |
| Fixed cost per click | `MANUAL_CPC` | Set `cpc_bid_micros` on the ad group |
| Show on page one as often as possible (awareness) | `TARGET_IMPRESSION_SHARE` | `create_google_ads_campaign` rejects it ("cpc_bid_ceiling_micros required", no parameter for it). Create as `MANUAL_CPC`, then `execute_google_ads_mutate` on `campaigns` with `update.targetImpressionShare { location, locationFractionMicros, cpcBidCeilingMicros }` and a matching `updateMask` |

Performance Max goes through `create_google_ads_pmax_campaign` (needs images, long headlines, business name); not built into the web app yet.

## Reading data

- Keyword research: `get_google_ads_keyword_ideas` with `country_codes: ["TH"]`, `language: "1044"`. Seed with the product name only; feature words such as "ไร้สาย" pull in unrelated terms. Volumes are banded for accounts without recent spend.
- Campaign list with metrics: one GAQL query on `campaign` with `segments.date DURING LAST_7_DAYS` returns only campaigns that served, so list campaigns separately and join. GAQL results come back in camelCase (`costMicros`, `advertisingChannelType`).
- Search terms, auction insights, device and hour reports have dedicated tools; use the `google-ads-search-terms` and `google-ads-analyzer` skills to interpret them.

## Errors seen

- `headlines[n] exceeds maximum length of 30 characters (got N)`: shorten; count Thai marks.
- Tool errors arrive as a normal result with `success: false` or an `error` field, not as a JSON-RPC error. `toolError()` in the client handles both.
