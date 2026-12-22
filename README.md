# FUTURE_DS_02 — SaaS Customer Retention & Churn Analytics (RavenStack)

> Client-ready, multi-table SaaS customer retention & churn analytics project built on the **RavenStack** dataset (`33,100` rows across 5 relational CSVs) — delivering an **interactive executive web dashboard**, censoring-aware cohort & Kaplan-Meier survival analysis, statistical significance testing (Wilson 95% CI + χ²), 16 analytical CSVs, 7 publication-grade SVG charts, automated verification tests (**32/32 passing**), and a consulting-grade executive report.

### Submission Links
- **GitHub Repository:** https://github.com/Deepak-yd/FUTURE_DS_02
- **Interactive Dashboard (GitHub Pages):** https://deepak-yd.github.io/FUTURE_DS_02/ *(enable Pages in repo Settings → Pages → Deploy from `main` `/ (root)`)* — also works **100% offline** by opening [`index.html`](index.html).
- **Executive Report:** [`docs/ANALYSIS_REPORT.md`](docs/ANALYSIS_REPORT.md)
- **Original Dataset Dictionary & Credit:** [`docs/DATASET_README.md`](docs/DATASET_README.md) (**Dataset Author: River @ Rivalytics**)

---

## Key SaaS KPIs at a Glance (2023–2024)

| Metric | Value | Notes |
| --- | ---: | --- |
| **Accounts / Churned (`accounts.churn_flag`)** | **500 / 110 (`22.0%`)** | Snapshot active: `390` accounts |
| **Subscriptions (Paid / Trial)** | **5,000 (`4,222` / `778`)** | Trials have `$0` MRR — excluded from ARPU/LTV |
| **Subscription Churn (All / Paid)** | **`9.72%` / `9.66%`** | `486` churned total (`408` paid, `78` trial) |
| **Active MRR / ARR** | **`$10.16M` / `$121.9M`** | **Gross MRR Retention: `89.6%`** |
| **Churned MRR / ARR Exposure** | **`$1.18M` / `$14.1M`** | **Enterprise = `78.6%` (`$926K`) of lost MRR** |
| **Paid ARPU** | **`$2,685.63 / mo`** | Enterprise `$5,844` · Pro `$1,487` · Basic `$561` |
| **Mature Cohort Median Churn Lifetime** | **`154 days`** | `2023-Q1–2024-Q2` (`n=188`); raw all-row `42d` Q4-censored |
| **Churn Events / Refunds Issued** | **`600` / `$8,652.25`** | `20.5%` post-upgrade (≤90d) · `10.2%` reactivations |

---

## Executive Highlights
- **Enterprise Revenue Concentration:** Enterprise is `34.5%` of subscriptions yet **`74.7%` of MRR (`$8.47M`)** — 1 average paid Enterprise churn costs **`10.4×`** Basic. Cutting Enterprise churn by `25%` preserves **`$231.6K` MRR / `$2.78M` ARR**.
- **Directional Churn Drivers (χ² + Wilson 95% CI):** **DevTools (`31.0%`)** churns at ~`2×` **Cybersecurity (`16.0%`)** (`p=0.066`), and **Event referrals (`30.2%`)** churn at `2.1×` **Partner (`14.6%`)** (`p=0.079`). Country differences are **not statistically significant** (`p=0.659`, small non-US `n`).
- **Support SLA Gap:** **Urgent** tickets (`34.6h` res / `86m` FRT) are handled **no faster** than **Low** tickets (`36.3h` / `91m`), and `41.3%` of tickets lack CSAT responses.
- **Data Governance Audit:** Flagged snapshot-vs-event churn mismatches (`277` active accounts appear in `churn_events.csv`), timestamp drift (`76.6%` usage before `sub.start_date`; `53.8%` tickets before `signup_date`), `21` `usage_id` collisions, and `2024-Q4` right-boundary censoring bias.

> Read the full executive report with statistical tests, LTV methodology, and 90-day playbook: **[`docs/ANALYSIS_REPORT.md`](docs/ANALYSIS_REPORT.md)**

---

## Visual Overview

### 1. Monthly New MRR vs. Churned MRR (2023–2024)
![Monthly New vs Churned MRR](outputs/charts/01_monthly_mrr_and_churn_trend.svg)

### 2. Account Churn by Industry & Referral Source (95% Wilson CI)
![Churn by Segment CI](outputs/charts/02_churn_by_segment_ci.svg)

### 3. Quarterly Subscription Cohort Retention Matrix
![Cohort Retention Heatmap](outputs/charts/03_cohort_retention_heatmap.svg)

### 4. Kaplan-Meier Subscription Survival Curve (Day 0–600)
![Kaplan-Meier Survival Curve](outputs/charts/04_kaplan_meier_survival_curve.svg)

### 5. MRR Exposure & Churn Concentration by Plan Tier
![MRR Exposure by Plan](outputs/charts/05_mrr_exposure_by_plan.svg)

### 6. Reported Churn Reasons & Lifecycle Signals
![Churn Reasons and Lifecycle](outputs/charts/06_churn_reasons_and_lifecycle.svg)

### 7. Support SLA Priority Audit
![Support SLA Audit](outputs/charts/07_support_sla_priority_audit.svg)

---

## Interactive Dashboard Features (`index.html`)
Zero-dependency, offline-safe, responsive light/dark dashboard with print-to-PDF:
- **Global cross-filters:** `Industry`, `Referral`, `Country`, `Plan Tier`, and `Signup Year`
- **Live Retention ROI Simulator:** Adjust churn reduction %, focus scope (All / Enterprise / Pro+Basic), and SaaS gross margin % to quantify saved MRR, ARR, and gross profit
- **Dynamic Cohort Matrix & Kaplan-Meier Survival Curve** recomputed live for every filter slice
- **Wilson 95% CI Error-Bar Charts**, χ² significance table, SLA audit, feature usage table, searchable Account Risk & Reconciliation explorer, and Export Filtered CSV

---

## Repository Structure

```text
FUTURE_DS_02/
├── index.html                                   # Interactive executive retention dashboard (GitHub Pages root)
├── assets/
│   ├── dashboard.css                            # Responsive light/dark theme + print-to-PDF styles
│   └── dashboard.js                             # Live cross-filtering, KM survival, CI charts & ROI simulator
├── ravenstack_*.csv                             # 5 raw source CSVs (33,100 rows total, read-only)
├── package.json                                 # Zero-dependency scripts (analyze, verify, all)
├── README.md                                    # Project overview & visual summary
├── docs/
│   ├── ANALYSIS_REPORT.md                       # Full executive consulting report & 90-day roadmap
│   └── DATASET_README.md                        # Original RavenStack data dictionary & license (River @ Rivalytics)
├── data/
│   ├── dashboard_data.js                        # Compact auto-generated bundle powering index.html
│   └── cleaned/
│       ├── accounts_enriched.csv                # 500 accounts joined with MRR, tickets, usage & audit flags
│       └── subscriptions_enriched.csv           # 5,000 subscriptions with tenure, cohort & censoring fields
├── scripts/
│   ├── analyze_retention.mjs                    # Multi-table ETL, cohort, KM, stats, SVG & bundle generator
│   └── verify_outputs.mjs                       # Automated reconciliation & integrity checks (32 tests)
└── outputs/
    ├── kpi_summary.csv · summary_metrics.json
    ├── data_integrity_audit.csv · cleaning_audit_log.json
    ├── churn_by_industry.csv · churn_by_referral.csv · churn_by_country.csv · churn_by_plan_tier_accounts.csv
    ├── subscriptions_by_plan_tier.csv · subscriptions_by_billing_autorenew.csv
    ├── cohort_retention_quarterly.csv · kaplan_meier_survival.csv · monthly_mrr_churn_trend.csv
    ├── churn_reasons_summary.csv · support_sla_analysis.csv · feature_usage_summary.csv
    ├── statistical_tests.csv · what_if_retention_scenarios.csv
    └── charts/*.svg                             # 7 publication-grade static SVG charts
```

## How to Reproduce

```bash
# Requires Node.js >= 18.0.0 (zero external dependencies)
npm run all
```

## Dataset Attribution
Original dataset: **RavenStack: Synthetic SaaS Dataset (Multi-Table)** by **River @ Rivalytics** (MIT-like license — see [`docs/DATASET_README.md`](docs/DATASET_README.md)). All names, domains, and records are synthetic with no PII.
