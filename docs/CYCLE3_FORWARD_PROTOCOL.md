# Strategy hypotheses and forward criteria

Protocol dated 1 December 2026 IST. The 2021–2026 archive is development evidence. Forward evidence starts after this protocol's published commit and after the required availability timestamps, exchange calendars, fill and margin inputs are verified. If the implementation or thresholds change, open a new untouched forward window.

| Hypothesis | Fixed entry rule using closed sessions |
|---|---|
| Volatility breakout | Close above/below the prior 20-session traded range and mean range of the latest five prior sessions at most 75% of the prior 15-session mean. Trade in the breakout direction. |
| Momentum | Trade in the direction of the 20-session close change if its absolute magnitude is at least 5%. |
| Mean reversion | Fade a close at least two standard deviations from the prior 20 closes if five-session mean range is no higher than the prior 15-session mean. |
| Seasonality | Test a long-only November–February calendar rule against the matched always-long baseline. |
| Regime | Separately attribute entries when the five-session mean range is at least 1.5 times the earlier 15-session mean. This grouping does not change signals. |

Primary forward horizon is five sessions for each hypothesis. One- and ten-session results are sensitivity only. Next-session entry, existing stop and target model, one concurrent position per strategy/horizon, flat before expiry using verified calendar rules, and complete per-leg cost, size and margin evidence are required. The Cycle 3 exploratory runs use archive sessions, the four-calendar-day cutoff sensitivity, and the prior cost stress model. This exercise can reject weak ideas and expose implementation defects.

## Forward acceptance

- Freeze source identities and hashes, exchange session hours, calendar and amendments, contract mapping, instrument sizing, cost inputs and strategy code before starting. Run in observation or paper mode.
- Require at least 12 calendar months and 60 nonoverlapping completed executions per primary hypothesis. Report the same time-aligned cash and always-long baselines. Compare only intervals with verified data and retain missing-data reasons.
- Require zero unresolved executions in qualifying samples, complete marking and margin coverage, and no margin shortfalls. Require net return above both baselines under base and doubled cost assumptions.
- Require a positive lower confidence bound on incremental net P&L using a session-block bootstrap with 20-session blocks and a one-sided familywise level of 5% across four primary hypotheses. Freeze the resampling seed with the forward manifest. Report the full equity path and maximum mark-to-market drawdown against a 10% starting-capital research limit.
- If the sample is incomplete or any criterion fails, record the reason and retain all results. An independently reviewed pass authorizes further paper research. Trading authorization remains a separate decision.
