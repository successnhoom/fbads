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
