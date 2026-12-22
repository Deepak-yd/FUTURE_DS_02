# SaaS Customer Retention & Churn Analysis — RavenStack (2023–2024)

**Client-Ready Executive Report | Project: `FUTURE_DS_02`**  
**Dataset:** RavenStack Multi-Table Synthetic SaaS Dataset (**credited to River @ Rivalytics** — preserved in [`DATASET_README.md`](DATASET_README.md))  
**Scope:** 5 relational CSV tables · **33,100 total rows** (500 accounts · 5,000 subscriptions · 25,000 feature usage logs · 2,000 support tickets · 600 churn events) · Snapshot date: `2024-12-31`  
**Reproducibility:** Zero-dependency Node.js pipeline (`npm run all` — 32/32 automated verification checks passing)

---

## 1. Executive Summary

This report analyzes customer retention, churn drivers, MRR/LTV economics, cohort survival, support SLAs, and telemetry integrity across **RavenStack's** 500 B2B SaaS pilot accounts and 5,000 subscriptions from **January 2023 through December 2024**.

Rather than quoting a single misleading churn rate, this analysis separates **account-level snapshot churn**, **subscription-level churn (paid vs. trial)**, and **historical churn-event logs**, and rigorously separates **real directional signals** from **small-sample noise** and **data-instrumentation artifacts**:

- **Enterprise drives revenue risk (`74.7%` of MRR):** Although Enterprise accounts for `34.5%` of subscriptions (`1,723 / 5,000`), it carries **`$8.47M` of `$11.34M` cumulative MRR** and **`$926.3K` of `$1.18M` churned MRR (`78.6%` of lost MRR!)**. One average paid Enterprise churn costs **`$5,844/mo` — `10.4×` a Basic subscription (`$561/mo`)**. Cutting Enterprise churn by just **25%** saves **`$231.6K` MRR / `$2.78M` ARR**.
- **Two borderline account-level churn signals (`p < 0.10`):**
  - **Industry (`χ² = 8.82, p = 0.066`):** **DevTools (`31.0%`, `35/113`)** churns at nearly **2×** the rate of **Cybersecurity (`16.0%`, `16/100`)** and **EdTech (`16.5%`, `13/79`)**.
  - **Referral Source (`χ² = 8.36, p = 0.079`):** **Event-sourced accounts (`30.2%`, `29/96`)** churn at **2.1×** the rate of **Partner referrals (`14.6%`, `13/89`)** and **1.7×** **Organic (`17.5%`, `20/114`)**.
- **Mature cohort survival is healthy — watch the `2024-Q4` right-boundary artifact:** Across mature cohorts (`2023-Q1`–`2024-Q2`, `n=188` churned), **median churned subscription lifetime is `154 days` (~5.1 months; P25 = `84d`, P75 = `254d`)**, with **M1 retention `99.1%–100.0%`**, **M6 `92.6%–98.1%`**, and **M12 `88.7%–94.3%`**. The raw `42-day` median and `2024-Q4` M1 dip (`94.0%`) are heavily affected by `41.4%` of subscriptions starting in `2024-Q4` right before the `2024-12-31` cutoff.
- **Urgent operational fix — flat support SLAs:** **Urgent** tickets (`34.6h` avg. resolution, `86m` FRT) receive **no faster triage** than **Low** priority tickets (`36.3h` resolution, `91m` FRT), and **`41.3%` (`825 / 2,000`)** of tickets lack CSAT survey responses.
- **Critical instrumentation gaps must be fixed before ML churn scoring:** `accounts.churn_flag` (`110` accounts) contradicts `churn_events.csv` (`352` accounts), `76.6%` of `feature_usage` logs precede `sub.start_date`, `53.8%` of `support_tickets` precede `account.signup_date`, and `21` short `usage_id`s collide.

### Headline SaaS KPI Scorecard

| Metric | Value | Scope / Note |
| --- | ---: | --- |
| **Total Accounts / Churned (`accounts.churn_flag`)** | **500 / 110 (`22.0%`)** | Active snapshot: `390` accounts (`78.0%`) |
| **Total Subscriptions / Paid / Trial** | **5,000 / 4,222 / 778** | Trials (`15.6%`) have `$0` MRR — excluded from ARPU/LTV |
| **Subscription Churn Rate (All / Paid)** | **`9.72%` / `9.66%`** | `486` churned total (`408` paid, `78` trial); `13` Day-0 exits |
| **Cumulative Cohort MRR** | **`$11,338,747`** | `ARR = MRR × 12` verified 100% (`0` mismatches) |
| **Active MRR / ARR (at `2024-12-31`)** | **`$10,159,608` / `$121.9M`** | **Gross MRR Retention: `89.6%`** |
| **Churned MRR / ARR Exposure** | **`$1,179,139` / `$14.1M`** | Enterprise accounts for **`$926,345` (`78.6%`)** of lost MRR |
| **Paid Subscription ARPU** | **`$2,685.63 / mo`** | Enterprise `$5,844` · Pro `$1,487` · Basic `$561` |
| **Churned Sub Lifetime (Raw vs. Mature Cohorts)** | **`42d` / `154d` median** | Raw `n=486` (41.4% Q4-skewed) vs. `2023-Q1–2024-Q2` `n=188` |
| **Churn Events Logged / Distinct Accounts** | **`600` / `352`** | `20.5%` post-upgrade (≤90d) · `10.2%` reactivations |
| **Refunds / Credits Issued** | **`$8,652.25`** | Across `142` churn events (`23.7%`) |
| **Support Tickets / CSAT (Rated)** | **`2,000` / `3.98 / 5.0`** | `825` (`41.3%`) missing CSAT response |

---

## 2. Relational Data Quality & Governance Audit

All five source CSVs were profiled and checked for referential integrity, date logic, duplicates, nulls, and cross-table flag consistency ([`data_integrity_audit.csv`](../outputs/data_integrity_audit.csv)). Raw CSV files were kept untouched; enriched datasets were written to [`accounts_enriched.csv`](../data/cleaned/accounts_enriched.csv) and [`subscriptions_enriched.csv`](../data/cleaned/subscriptions_enriched.csv).

| Table | Check | Finding | Severity | Analyst Decision |
| --- | --- | ---: | :---: | --- |
| All 5 tables | FK orphan records | `0` | Pass | 100% referentially complete |
| `subscriptions` | `ARR = MRR × 12` | `0` mismatches | Pass | Verified across all `5,000` rows |
| `subscriptions` | `end_date < start_date` | `0` | Pass | `4,514` blank `end_date` = active (`churn_flag=False`) |
| `accounts` vs `churn_events` | Active accounts with churn events | **`277`** | **High** | `110` flagged churned vs `352` accounts with events (`35` flagged lack events); report all 3 churn lenses transparently |
| `feature_usage` | `usage_date < sub.start_date` | **`19,142` (`76.6%`)** | **High** | `290` also post-`end_date`; **excluded** from lag-based predictive claims |
| `support_tickets` | `submitted_at < account.signup_date` | **`1,077` (`53.8%`)** | **High** | Safe for aggregate SLA priority audits, **not** tenure-lag churn modeling |
| `feature_usage` | Duplicate `usage_id` collisions | **`21`** | **Medium** | `3` exact `(sub, date, feature)` pairs; surrogate index used in ETL |
| `support_tickets` | Null `satisfaction_score` | **`825` (`41.3%`)** | **Medium** | Retained as survey non-response; excluded from mean CSAT (`n=1,175`) |
| `churn_events` | Blank `feedback_text` | `148` (`24.7%`) | Low | Retained with `reason_code` |

> **Why this matters to a real founder:** Before investing in a machine-learning churn prediction model, data engineering must fix timestamp synchronization (`usage_date`, `submitted_at`), unique ID generation (`UUIDv4`), and snapshot-vs-event churn flag reconciliation. Garbage timestamps silently destroy predictive feature pipelines.

---

## 3. MRR Dynamics & Plan-Tier Economics

![Monthly New MRR vs Churned MRR](../outputs/charts/01_monthly_mrr_and_churn_trend.svg)

![MRR Exposure by Plan Tier](../outputs/charts/05_mrr_exposure_by_plan.svg)

| Plan Tier | Total Subs | Paid / Trial | Sub Share % | Churn % (All / Paid) | Total MRR | MRR Share % | Churned MRR | Avg Paid MRR | Est. Gross LTV (80% GM)\* |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Enterprise** | `1,723` | `1,450 / 273` | `34.5%` | `9.98%` / `10.07%` | `$8,473,221` | **`74.7%`** | **`$926,345`** | `$5,843.60` | **`$229,706`** |
| **Pro** | `1,675` | `1,416 / 259` | `33.5%` | `9.67%` / `9.46%` | `$2,105,089` | `18.6%` | `$180,271` | `$1,486.64` | `$63,495` |
| **Basic** | `1,602` | `1,356 / 246` | `32.0%` | `9.49%` / `9.44%` | `$760,437` | `6.7%` | `$72,523` | `$560.79` | `$24,896` |

> \*Estimated LTV uses observed paid monthly churn (`1.80%–2.04%` implied) and an illustrative **80% SaaS gross margin** (`LTV = ARPU / monthly_churn × 0.80`). Actual unit economics require true COGS/hosting/CS cost data.

### Billing & Lifecycle Flag Patterns ([`subscriptions_by_billing_autorenew.csv`](../outputs/subscriptions_by_billing_autorenew.csv))
- **Downgrades elevate churn risk:** Subscriptions with `downgrade_flag=True` churn at **`11.47%` (`25/218`)** vs. **`8.70%` (`46/529`)** for `upgrade_flag=True` (`+32%` relative risk).
- **Monthly vs. Annual / Auto-Renew / Trial:** In this dataset, churn is nearly flat across `monthly` (`9.41%`) vs. `annual` (`10.04%`), `auto_renew=True` (`9.74%`) vs. `False` (`9.65%`), and `paid` (`9.66%`) vs. `trial` (`10.03%`). Note that `annual` contracts in production SaaS normally show lower mid-term churn; confirm billing-term enforcement in RavenStack's subscription engine.

---

## 4. Cohort Retention & Kaplan-Meier Survival Analysis

![Quarterly Subscription Cohort Retention Matrix](../outputs/charts/03_cohort_retention_heatmap.svg)

![Kaplan-Meier Subscription Survival Curve](../outputs/charts/04_kaplan_meier_survival_curve.svg)

- **Mature cohorts (`2023-Q1` to `2024-Q2`)** demonstrate remarkably stable retention:
  - **Month 1 (30d):** `99.01%–100.00%`
  - **Month 3 (90d):** `96.55%–100.00%`
  - **Month 6 (180d):** `92.61%–98.11%`
  - **Month 12 (365d):** `88.67%–94.34%`
  - **Month 18 (545d):** `83.87%` (`2023-Q1`, `n=31`), `90.57%` (`2023-Q2`, `n=106`)
- **Overall Kaplan-Meier Survival (`n=5,000`, right-censored at `2024-12-31`):**
  - Day 0: **`99.74%`** (`13` same-day exits) · Day 30: **`95.52%`** · Day 90: **`92.15%`** · Day 180: **`89.10%`** · Day 365: **`84.73%`** · Day 600: **`79.72%`**.
- **Critical Bias Callout (`2024-Q4`):** `2,069` subscriptions (`41.4%` of all rows) started in `2024-Q4` near the `2024-12-31` snapshot. Because synthetic churned rows must end on or before `2024-12-31`, `168 / 208` `2024-Q4` churns compress into `≤30 days` — creating an apparent M1 drop to `94.01%` and pulling the pooled median churned lifetime down from **`154 days` (mature cohorts)** to **`42 days` (all rows)**. Always evaluate cohorts on uncensored horizons!

---

## 5. Churn Drivers & Statistical Rigor (Chi-Square & Wilson 95% CI)

![Account Churn Rate by Industry and Referral Source with 95% CI](../outputs/charts/02_churn_by_segment_ci.svg)

| Hypothesis Test (`n=500` accounts) | χ² | df | p-value | Verdict |
| --- | ---: | ---: | ---: | --- |
| **Account Churn × Industry** | `8.8232` | `4` | **`0.0657`** | Borderline signal (`p < 0.10`) — investigate |
| **Account Churn × Referral Source** | `8.3566` | `4` | **`0.0794`** | Borderline signal (`p < 0.10`) — investigate |
| Account Churn × Country | `4.1321` | `6` | `0.6588` | **Not significant** (small non-US `n=22–58`) |
| Account Churn × Trial Flag | `0.9985` | `1` | `0.3177` | Not significant (`25.8%` vs `21.1%`) |
| Account Churn × Initial Plan Tier | `0.0014` | `2` | `0.9993` | Zero difference (flat `21.9%–22.1%`) |

- **Industry Standouts:** **DevTools (`30.97%`, 95% CI `23.2%–40.0%`, `n=113`)** vs. **Cybersecurity (`16.00%`, `10.1%–24.4%`, `n=100`)** and **EdTech (`16.46%`, `9.9%–26.2%`, `n=79`)**.
- **Acquisition Channel Standouts:** **Event (`30.21%`, `21.9%–40.0%`, `n=96`)** vs. **Partner (`14.61%`, `8.7%–23.4%`, `n=89`)** and **Organic (`17.54%`, `11.7%–25.6%`, `n=114`)**.
- **Country Caution:** Germany (`32.0%`, `n=25`) vs. Australia (`12.5%`, `n=32`) show massive overlapping Wilson 95% CIs (`17.2%–51.6%` vs `5.0%–28.1%`) — **do not cut regional marketing on raw percentages alone**.
- **Account Averages (Active vs. Churned):** Ticket count (`4.02` vs `3.93`), CSAT (`3.96` vs `4.00`), error count (`28.23` vs `28.15`), and beta error rate (`30.6%` vs `31.0%` core) show **no significant separation** in this synthetic dataset.

---

## 6. Churn Reasons, Lifecycle Signals & Support SLA Audit

![Reported Churn Reasons and Lifecycle Signals](../outputs/charts/06_churn_reasons_and_lifecycle.svg)

![Support SLA Priority Audit](../outputs/charts/07_support_sla_priority_audit.svg)

- **Churn Reasons (`n=600` events):** Evenly distributed — **`features` (`114`, `19.0%`)**, **`support` (`104`, `17.3%`)**, **`budget` (`104`, `17.3%`)**, **`unknown` (`95`, `15.8%`)**, **`competitor` (`92`, `15.3%`)**, and **`pricing` (`91`, `15.2%`)**.
- **Exit Feedback (`n=600`):** `too expensive` (`161`), `missing features` (`155`), `(empty)` (`148`, `24.7%`), `switched to competitor` (`136`).
- **Key Lifecycle Warning:** **`20.5%` (`123 / 600`) of churn events occurred within 90 days of an upgrade** — highlighting post-expansion onboarding / value-realization risk! Meanwhile, **`10.2%` (`61 / 600`) are reactivations** (meaning win-back campaigns work!).
- **Support SLA Gap:** Across `2,000` tickets, **`urgent` (`34.6h` resolution, `86m` FRT)** receives virtually identical handling to **`low` (`36.3h`, `91m`)**, **`medium` (`35.6h`, `86m`)**, and **`high` (`37.0h`, `91m`)** — a clear operational failure to enforce priority routing!

---

## 7. What-If Retention Scenarios & 90-Day Action Plan

### Saved MRR / ARR Sensitivity ([`what_if_retention_scenarios.csv`](../outputs/what_if_retention_scenarios.csv))

| Policy Scenario | Target Lost MRR Base | MRR Saved | ARR Saved | Gross Profit Impact (80% GM) |
| --- | ---: | ---: | ---: | ---: |
| Reduce **ALL** churn by `10%` | `$1,179,139` | `$117,914` | `$1,414,967` | `$1,131,973` |
| Reduce **ALL** churn by `20%` | `$1,179,139` | `$235,828` | `$2,829,934` | `$2,263,947` |
| Reduce **ALL** churn by `30%` | `$1,179,139` | `$353,742` | `$4,244,900` | `$3,395,920` |
| Reduce **Enterprise** churn by **`25%`** | `$926,345` | **`$231,586`** | **`$2,779,035`** | **`$2,223,228`** |
| Reduce **Enterprise** churn by `40%` | `$926,345` | `$370,538` | `$4,446,456` | `$3,557,165` |

### Prioritized 90-Day Retention Playbook

| Priority | Initiative | Target Scope | Mechanism | Target Outcome |
| :---: | --- | --- | --- | --- |
| **P0 (Days 1–30)** | **Enterprise Expansion & Save Desk** | Enterprise (`74.7%` MRR) | Mandatory 30/60/90-day post-upgrade check-ins (`20.5%` churn follows upgrade!) + automated save-desk play on `downgrade_flag=True` | Cut Ent. churn `25%` → **`$2.78M` ARR saved** |
| **P0 (Days 1–30)** | **Priority-Tiered Support SLAs** | Support Ops (`2,000` tickets) | Separate `urgent` queue (`≤30m` FRT, `≤12h` resolution); 1-click post-close CSAT prompt to close `41.3%` blind spot | Urgent FRT `<30m` · CSAT response `>75%` |
| **P0 (Days 15–45)** | **Fix Churn Telemetry & Timestamps** | Data & Product Eng | Reconcile `accounts.churn_flag` vs `churn_events`, fix pre-signup/pre-start timestamp drift, replace colliding `usage_id`s with UUIDv4 | `0` drift/mismatch rows before ML scoring |
| **P1 (Days 30–60)** | **DevTools Vertical Onboarding** | DevTools (`31.0%` churn) | Technical SE-led onboarding & exit interviews targeting top reason (`features` `19.0%`) | Reduce DevTools churn `<22%` |
| **P1 (Days 30–90)** | **Rebalance Event → Partner Channels** | Growth (`event` `30.2%` vs `partner` `14.6%`) | Tighten ICP lead scoring at events; grow co-selling partner incentives | Shift acquisition mix `+15%` to partner/organic |
| **P2 (Days 45–90)** | **Automated Win-Back Sequences** | Churned pool (`10.2%` reactivations) | 60/120-day triggered win-back emails referencing shipped roadmap items addressing `missing features` | Lift reactivation rate & cut `unknown` exit tags |

---

## 8. Attribution & Limitations
- **Dataset Credit:** RavenStack synthetic SaaS dataset created by **River @ Rivalytics** ([`docs/DATASET_README.md`](DATASET_README.md)).
- **Limitations:** Synthetic data exhibits timestamp drift in `feature_usage` and `support_tickets`, right-boundary compression in `2024-Q4`, and flat plan/billing churn rates. LTV estimates assume an illustrative `80%` SaaS gross margin. All statistical claims distinguish borderline signals (`p < 0.10`) from non-significant noise (`p > 0.30`).
