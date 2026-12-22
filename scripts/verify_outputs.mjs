import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'outputs');
const CLEAN = path.join(ROOT, 'data', 'cleaned');

function parseCSV(text) {
  const rows = []; let row = []; let field = ''; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = []; field = '';
    } else field += ch;
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ''));
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  return rows;
}
function readCSV(fp) {
  const rows = parseCSV(fs.readFileSync(fp, 'utf8'));
  const hdr = rows[0];
  return rows.slice(1).map((r) => Object.fromEntries(hdr.map((h, i) => [h, r[i] ?? ''])));
}

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; console.log(`  PASS: ${msg}`); }
  else { failed++; console.error(`  FAIL: ${msg}`); }
}

console.log('=== FUTURE_DS_02 Automated Verification Suite ===\n');
const summary = JSON.parse(fs.readFileSync(path.join(OUT, 'summary_metrics.json'), 'utf8'));
const k = summary.kpis;

console.log('[1] Source & Cleaned Row Reconciliation');
const acctsClean = readCSV(path.join(CLEAN, 'accounts_enriched.csv'));
const subsClean = readCSV(path.join(CLEAN, 'subscriptions_enriched.csv'));
assert(acctsClean.length === 500 && acctsClean.length === k.totalAccts, `accounts_enriched.csv has ${acctsClean.length} rows`);
assert(subsClean.length === 5000 && subsClean.length === k.totalSubs, `subscriptions_enriched.csv has ${subsClean.length} rows`);
assert(k.paidSubs + k.trialSubs === k.totalSubs, `paid (${k.paidSubs}) + trial (${k.trialSubs}) = total (${k.totalSubs})`);
assert(k.activeSubs + k.churnedSubs === k.totalSubs, `active (${k.activeSubs}) + churned (${k.churnedSubs}) = total (${k.totalSubs})`);
assert(summary.integrity.orphanSubs + summary.integrity.orphanUsage + summary.integrity.orphanTickets + summary.integrity.orphanChurns === 0, 'Zero FK orphan records across all 5 tables');

console.log('\n[2] Financial & Segment Reconciliation');
const sumCol = (file, col) => readCSV(path.join(OUT, file)).reduce((s, r) => s + Number(r[col]), 0);
for (const f of ['churn_by_industry.csv', 'churn_by_referral.csv', 'churn_by_country.csv', 'churn_by_plan_tier_accounts.csv']) {
  const tot = sumCol(f, 'Total Accounts');
  const ch = sumCol(f, 'Churned');
  assert(tot === k.totalAccts && ch === k.churnedAccts, `${f} reconciles (${ch}/${tot} churned accounts)`);
}
assert(sumCol('subscriptions_by_plan_tier.csv', 'Total MRR') === k.totalMRR, `subscriptions_by_plan_tier Total MRR == $${k.totalMRR}`);
assert(sumCol('subscriptions_by_plan_tier.csv', 'Active MRR') === k.activeMRR, `subscriptions_by_plan_tier Active MRR == $${k.activeMRR}`);
assert(sumCol('subscriptions_by_plan_tier.csv', 'Churned MRR') === k.churnedMRR, `subscriptions_by_plan_tier Churned MRR == $${k.churnedMRR}`);
assert(sumCol('monthly_mrr_churn_trend.csv', 'New MRR') === k.totalMRR, `monthly_mrr_churn_trend New MRR == $${k.totalMRR}`);
assert(sumCol('monthly_mrr_churn_trend.csv', 'Churned MRR') === k.churnedMRR, `monthly_mrr_churn_trend Churned MRR == $${k.churnedMRR}`);
assert(sumCol('churn_reasons_summary.csv', 'Events') === k.churnEventsCount, `churn_reasons_summary Events == ${k.churnEventsCount}`);
assert(Math.abs(sumCol('churn_reasons_summary.csv', 'Refund USD') - k.totalRefunds) < 0.05, `churn_reasons_summary Refunds == $${k.totalRefunds}`);
assert(sumCol('support_sla_analysis.csv', 'Tickets') === k.ticketsCount, `support_sla_analysis Tickets == ${k.ticketsCount}`);

console.log('\n[3] Kaplan-Meier Monotonicity & Cohort Checks');
const km = readCSV(path.join(OUT, 'kaplan_meier_survival.csv')).map((r) => Number(r['All Survival %']));
const mono = km.every((v, i) => i === 0 || v <= km[i - 1]);
assert(mono && km[0] <= 100 && km[0] > 99 && km[km.length - 1] > 0, `Kaplan-Meier curve is monotonically non-increasing (${km[0]}% -> ${km[km.length - 1]}%, same-day exits at Day 0)`);
assert(summary.cohorts.length === 8, `All 8 quarterly cohorts (2023-Q1 to 2024-Q4) generated`);

console.log('\n[4] SVG Chart Integrity');
const expectedCharts = [
  '01_monthly_mrr_and_churn_trend.svg',
  '02_churn_by_segment_ci.svg',
  '03_cohort_retention_heatmap.svg',
  '04_kaplan_meier_survival_curve.svg',
  '05_mrr_exposure_by_plan.svg',
  '06_churn_reasons_and_lifecycle.svg',
  '07_support_sla_priority_audit.svg',
];
for (const name of expectedCharts) {
  const fp = path.join(OUT, 'charts', name);
  const c = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
  assert(c.startsWith('<svg') && c.trim().endsWith('</svg>') && c.length > 1500 && !c.includes('NaN') && !c.includes('undefined'), `${name} (${c.length} bytes, valid SVG)`);
}

console.log('\n[5] Interactive Dashboard Integrity & Bundle Check');
for (const rel of ['index.html', 'assets/dashboard.css', 'assets/dashboard.js', 'data/dashboard_data.js']) {
  const fp = path.join(ROOT, rel);
  assert(fs.existsSync(fp) && fs.statSync(fp).size > 500, `${rel} exists (${fs.existsSync(fp) ? fs.statSync(fp).size : 0} bytes)`);
}
const bCode = fs.readFileSync(path.join(ROOT, 'data', 'dashboard_data.js'), 'utf8');
const m = bCode.match(/window\.RAVENSTACK_DATA\s*=\s*(\{[\s\S]*\});/);
const b = m ? JSON.parse(m[1]) : null;
assert(Boolean(b) && b.accounts.length === 500 && b.subs.length === 5000, 'Dashboard bundle has 500 accounts & 5,000 subscriptions');
if (b) {
  const bMrr = b.subs.reduce((s, r) => s + r[11], 0);
  const bChurned = b.subs.filter((r) => r[10] === 1).length;
  const bAcctCh = b.accounts.filter((a) => a[9] === 1).length;
  assert(bMrr === k.totalMRR && bChurned === k.churnedSubs && bAcctCh === k.churnedAccts, `Dashboard bundle exact match: MRR=$${bMrr}, churnedSubs=${bChurned}, churnedAccts=${bAcctCh}`);
}

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
process.exit(failed === 0 ? 0 : 1);
