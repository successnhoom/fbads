# Third-party skills in this folder

These skills were copied from public GitHub repositories on 2026-12-09. Each folder keeps the upstream LICENSE file. Content was read in full before it was added; setup scripts, hooks and permission presets from the upstream repositories were deliberately left out.

| Folder | Source | Commit | License | Changes |
|---|---|---|---|---|
| `meta-ads-analyzer/` | https://github.com/mathiaschu/meta-ads-analyzer (`skill/`) | `9088472ddacd` | MIT | none |
| `meta-ads-mcp-launch/` | https://github.com/sepivip/meta-ads-skill | `15f61cf62b01` | MIT | skill renamed from `meta-ads` |
| `meta-ads-api-guide/` | https://github.com/YSY-99/meta-ads-api-field-guide (`.claude-template/skills/meta-ads` + 6 files of `docs/`) | `077a52b6e7c5` | MIT | skill renamed from `meta-ads`; links repointed to `references/`; reference table trimmed to the bundled files |
| `meta-ads-decision-system/references/` | https://github.com/coreyhaines31/marketingskills (`skills/ads/references/`) | `911ac974ec2f` | MIT | reference files unchanged; `SKILL.md` wrapper written for this project |
| `meta-ads-audit/references/` | https://github.com/AgriciDaniel/claude-ads (`plugins/paid-ads/skills/ads/references/`, 5 Meta files) | `660b53340df3` | MIT | reference files unchanged; `SKILL.md` wrapper written for this project; the plugin's Python engine, other platforms and install scripts are not included |
| `meta-ads-creative/references/` | https://github.com/coreyhaines31/marketingskills (`skills/ad-creative/references/hook-system.md`, `awareness-headlines.md`, `skills/ads/references/ad-copy-templates.md`) | `911ac974ec2f` | MIT | reference files unchanged; `SKILL.md` wrapper written for this project |

Notes on freshness: `meta-ads-api-guide` was last verified by its author against Marketing API v24.0. Version numbers in it are historical; this project targets v27.0.

The full `paid-ads` plugin of AgriciDaniel/claude-ads was reviewed (no hooks, no MCP servers; scripts create a hash-locked virtualenv and fetch pages or images only when asked). It is not enabled through `.claude/settings.json` because Claude Code does not install marketplace plugins from a committed project file in cloud sessions. To use the whole plugin on a local machine: `claude plugin install paid-ads --marketplace AgriciDaniel/claude-ads --scope project`.

## Google Ads skills (added 2026-12-13)

Each file was read in full by a review pass before it was added. No scripts, hooks, MCP configuration or install steps were copied.

| Folder | Source | Commit | License | Changes |
|---|---|---|---|---|
| `google-ads-analyzer/` | https://github.com/mathiaschu/google-ads-analyzer (`skill/`) | `9ae39c23bc73` | MIT | write-tools section replaced with a pointer to `google-ads-write`; references to the upstream MCP server's tool names generalised; corrected a manager-account filter, the attribution-model list, the PMax brand-exclusion mechanism and two stale reporting notes |
| `google-ads-audit/` | https://github.com/itallstartedwithaidea/google-ads-skills (`skills/google-ads-audit`) | `6f0f9955f920` | Apache-2.0 | none |
| `google-ads-write/` | same repository (`skills/google-ads-write`) | `6f0f9955f920` | Apache-2.0 | project note added (action names are abstract); removed "estimated position impact"; tightened the apply-recommendation rule |
| `google-ads-search-terms/` | https://github.com/Ryze-AI-Adgent/google-ads-skills (`skills/search-terms-cleanup`) | `d6d01049a61b` | MIT | renamed; all vendor promotion, tracking links, connector set-up and live-mode sections removed; sibling skill names repointed |
| `google-ads-smart-bidding/` | same repository (`skills/smart-bidding-check`) | `d6d01049a61b` | MIT | same as above |
| `google-ads-pmax/` | same repository (`skills/pmax-audit`) | `d6d01049a61b` | MIT | same as above |

Credits carried by the upstream files: check H of `google-ads-search-terms` and the starting-target rule of `google-ads-smart-bidding` adapt ideas from aaron-he-zhu's aaron-marketing-skills (Apache-2.0), per the upstream NOTICE.

Not included, on purpose: the upstream `google-ads-mcp` skill (unpinned install, credentials in files, raw mutate tool) and the AgriciDaniel Google reference files (not usable without the rest of that plugin).

The three export-based skills (`google-ads-search-terms`, `google-ads-smart-bidding`, `google-ads-pmax`) work from files exported from Google Ads; they state that their menu paths were not verified in a live account.

## Written for this project (not third party)

- `google-ads-rsa-copy`: Responsive Search Ad copy rules, including Thai character counting verified against the live service.
- `google-ads-pipeboard-launch`: build order, targeting, bidding and cleanup for Google Ads through Pipeboard, from live calls on 2026-12-23.
