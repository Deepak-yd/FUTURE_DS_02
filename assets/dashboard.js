(() => {
  'use strict';

  const D = window.RAVENSTACK_DATA;
  if (!D) {
    document.getElementById('load-error')?.classList.remove('hidden');
    return;
  }

  const { dims, accounts, subs, reasons, slaRows, statTests, integrityRows, topFeatures, feedbackDist, lifecycleStats } = D;

  const state = {
    industry: 'ALL',
    referral: 'ALL',
    country: 'ALL',
    plan: 'ALL',
    year: 'ALL',
    simRed: 25,
    simGm: 80,
    simScope: 'ent',
    acctMode: 'all',
    acctSearch: '',
  };

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const money = (n, d = 0) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  const shortMoney = (n) => {
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
    return `${sign}$${abs.toFixed(0)}`;
  };
  const pct = (n, d = 1) => `${n.toFixed(d)}%`;

  function niceMax(val) {
    if (val <= 0) return 10;
    const exp = Math.floor(Math.log10(val));
    const f = val / 10 ** exp;
    let nf = 10;
    if (f <= 1.2) nf = 1.2; else if (f <= 1.5) nf = 1.5; else if (f <= 2) nf = 2;
    else if (f <= 2.5) nf = 2.5; else if (f <= 3) nf = 3; else if (f <= 4) nf = 4;
    else if (f <= 5) nf = 5; else if (f <= 6) nf = 6; else if (f <= 8) nf = 8;
    return nf * 10 ** exp;
  }

  function wilson95(k, n) {
    if (n === 0) return [0, 0];
    const z = 1.959964, p = k / n, denom = 1 + (z * z) / n;
    const center = (p + (z * z) / (2 * n)) / denom;
    const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
    return [Math.max(0, center - half) * 100, Math.min(1, center + half) * 100];
  }

  // Tooltip
  const tipEl = document.getElementById('chart-tooltip');
  function showTip(e, html) {
    tipEl.innerHTML = html;
    tipEl.classList.remove('hidden');
    const pad = 14, rect = tipEl.getBoundingClientRect();
    let x = e.clientX + pad, y = e.clientY + pad;
    if (x + rect.width > window.innerWidth - 10) x = e.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = e.clientY - rect.height - pad;
    tipEl.style.left = `${Math.max(8, x)}px`;
    tipEl.style.top = `${Math.max(8, y)}px`;
  }
  const hideTip = () => tipEl.classList.add('hidden');
  function bindTips(container) {
    container.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('pointerenter', (e) => showTip(e, el.getAttribute('data-tip')));
      el.addEventListener('pointermove', (e) => showTip(e, el.getAttribute('data-tip')));
      el.addEventListener('pointerleave', hideTip);
    });
  }

  // Theme
  const root = document.documentElement;
  const moonIcon = document.getElementById('theme-icon-moon');
  const sunIcon = document.getElementById('theme-icon-sun');
  function setTheme(t) {
    root.setAttribute('data-theme', t);
    moonIcon.classList.toggle('hidden', t === 'dark');
    sunIcon.classList.toggle('hidden', t !== 'dark');
    try { localStorage.setItem('ravenstack-theme', t); } catch {}
  }
  let savedTheme = 'light';
  try { savedTheme = localStorage.getItem('ravenstack-theme') || 'light'; } catch {}
  setTheme(savedTheme);

  // Filters
  const fillSelect = (id, arr) => {
    const sel = document.getElementById(id);
    arr.forEach((v, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = v;
      sel.appendChild(o);
    });
  };
  fillSelect('filter-industry', dims.industries);
  fillSelect('filter-referral', dims.referrals);
  fillSelect('filter-country', dims.countries);
  fillSelect('filter-plan', dims.plans);

  // Account tuple: [0:id, 1:name, 2:indI, 3:refI, 4:ctryI, 5:planI, 6:yrIdx, 7:seats, 8:trial, 9:churn, 10:actMrr, 11:chMrr, 12:paidSubs, 13:chSubs, 14:tix, 15:esc, 16:csat, 17:chEvts, 18:refUsd, 19:mismatch]
  // Sub tuple:     [0:acctIdx, 1:stMo, 2:enMo, 3:cohQ, 4:planI, 5:billI, 6:autoR, 7:trial, 8:up, 9:down, 10:churn, 11:mrr, 12:durDays]
  function getFiltered() {
    const ind = state.industry === 'ALL' ? -1 : Number(state.industry);
    const ref = state.referral === 'ALL' ? -1 : Number(state.referral);
    const ctry = state.country === 'ALL' ? -1 : Number(state.country);
    const plan = state.plan === 'ALL' ? -1 : Number(state.plan);
    const yr = state.year === 'ALL' ? -1 : Number(state.year);

    const acctIdxSet = new Set();
    const fAccts = [];
    accounts.forEach((a, i) => {
      if (ind >= 0 && a[2] !== ind) return;
      if (ref >= 0 && a[3] !== ref) return;
      if (ctry >= 0 && a[4] !== ctry) return;
      if (yr >= 0 && a[6] !== yr) return;
      acctIdxSet.add(i);
      if (plan >= 0 && a[5] !== plan) return;
      fAccts.push(a);
    });

    const fSubs = subs.filter((s) => {
      if (!acctIdxSet.has(s[0])) return false;
      if (plan >= 0 && s[4] !== plan) return false;
      return true;
    });
    return { fAccts, fSubs };
  }

  // -------------------------------------------------------------------------
  // Tab 1: Overview & MRR
  // -------------------------------------------------------------------------
  function renderOverview(fAccts, fSubs) {
    const nA = fAccts.length, chA = fAccts.filter((a) => a[9] === 1).length;
    const acctChurn = nA ? (chA / nA) * 100 : 0;
    const nS = fSubs.length, chS = fSubs.filter((s) => s[10] === 1).length;
    const paidS = fSubs.filter((s) => s[7] === 0);
    const paidCh = paidS.filter((s) => s[10] === 1).length;
    const totalMRR = fSubs.reduce((sum, s) => sum + s[11], 0);
    const chMRR = fSubs.filter((s) => s[10] === 1).reduce((sum, s) => sum + s[11], 0);
    const actMRR = totalMRR - chMRR;
    const grr = totalMRR > 0 ? (actMRR / totalMRR) * 100 : 0;
    const arpu = paidS.length ? totalMRR / paidS.length : 0;

    const entMrr = fSubs.filter((s) => s[4] === 0).reduce((x, s) => x + s[11], 0);
    const entShare = totalMRR > 0 ? (entMrr / totalMRR) * 100 : 0;

    document.getElementById('dynamic-banner').innerHTML = nA === 0
      ? '<span>No accounts match this filter combination. Click <strong>Reset</strong>.</span>'
      : `<span><strong>Account Churn:</strong> ${chA}/${nA} (${pct(acctChurn)})</span>
         <span><strong>Enterprise MRR Concentration:</strong> ${pct(entShare)} of selection MRR</span>
         <span><strong>Paid ARPU:</strong> ${money(arpu)}/mo · <strong>Churned ARR Exposure:</strong> ${shortMoney(chMRR * 12)}</span>`;

    document.getElementById('kpi-grid').innerHTML = [
      { l: 'Account Churn Rate', v: pct(acctChurn), cls: acctChurn > 25 ? 'neg' : acctChurn < 18 ? 'pos' : '', f: `${chA} of ${nA} accounts` },
      { l: 'Paid Sub Churn', v: pct(paidS.length ? (paidCh / paidS.length) * 100 : 0), cls: '', f: `${paidCh} / ${paidS.length.toLocaleString()} paid (${nS - paidS.length} trials)` },
      { l: 'Active MRR', v: shortMoney(actMRR), cls: 'pos', f: `ARR ${shortMoney(actMRR * 12)}` },
      { l: 'Churned MRR', v: shortMoney(chMRR), cls: 'neg', f: `${chS} ended subs · ${shortMoney(chMRR * 12)} ARR` },
      { l: 'Gross MRR Retention', v: pct(grr), cls: grr >= 90 ? 'pos' : '', f: `Of ${shortMoney(totalMRR)} cohort MRR` },
      { l: 'Paid Sub ARPU', v: money(arpu), cls: '', f: `Monthly per paid subscription` },
    ].map((k) => `<div class="kpi-card"><span class="kpi-label">${k.l}</span><span class="kpi-value ${k.cls}">${k.v}</span><span class="kpi-foot">${k.f}</span></div>`).join('');

    // Monthly New vs Churned MRR Chart
    const mArr = dims.months.map((mo, mi) => {
      let newM = 0, chM = 0, newS = 0, chC = 0;
      for (const s of fSubs) {
        if (s[1] === mi) { newM += s[11]; newS++; }
        if (s[2] === mi) { chM += s[11]; chC++; }
      }
      return { mo, newM, chM, net: newM - chM, newS, chC };
    });
    const host = document.getElementById('chart-mrr');
    const W = 980, H = 300, ml = 64, mr = 18, top = 20, h = 235, bot = top + h, pw = W - ml - mr;
    const maxNew = niceMax(Math.max(1000, ...mArr.map((x) => x.newM)));
    const maxCh = niceMax(Math.max(1000, ...mArr.map((x) => x.chM)));
    const sMax = maxNew, sMin = -maxCh * 1.4;
    const yOf = (v) => top + ((sMax - v) / (sMax - sMin)) * h;
    const zeroY = yOf(0), step = pw / mArr.length, bw = step * 0.36;

    const svg = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly MRR Trend">`];
    [sMax, sMax / 2, 0, sMin].forEach((v) => {
      const y = yOf(v);
      svg.push(`<line x1="${ml}" y1="${y.toFixed(1)}" x2="${W - mr}" y2="${y.toFixed(1)}" stroke="${v === 0 ? 'var(--border-strong)' : 'var(--border)'}" stroke-width="${v === 0 ? 1.2 : 1}" stroke-dasharray="${v === 0 ? '' : '3,3'}"/>`);
      svg.push(`<text x="${ml - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10">${shortMoney(v)}</text>`);
    });
    const netPts = [];
    mArr.forEach((m, i) => {
      const cx = ml + i * step + step / 2;
      const tip = esc(`<strong>${m.mo}</strong><div class="tt-row"><span>New MRR (${m.newS} subs)</span><span class="tt-pos">${money(m.newM)}</span></div><div class="tt-row"><span>Churned MRR (${m.chC} subs)</span><span class="tt-neg">-${money(m.chM)}</span></div><div class="tt-row"><span>Net New MRR</span><span>${money(m.net)}</span></div>`);
      const ny = yOf(m.newM), cy = yOf(-m.chM);
      svg.push(`<g class="chart-bar-hit" data-tip="${tip}">`);
      svg.push(`<rect x="${(cx - bw - 1).toFixed(1)}" y="${ny.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, zeroY - ny).toFixed(1)}" rx="1.5" fill="var(--blue)" opacity="0.85"/>`);
      svg.push(`<rect x="${(cx + 1).toFixed(1)}" y="${zeroY.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, cy - zeroY).toFixed(1)}" rx="1.5" fill="var(--red)" opacity="0.85"/>`);
      svg.push(`</g>`);
      netPts.push(`${cx.toFixed(1)},${yOf(m.net).toFixed(1)}`);
      if (i % 3 === 0 || i === mArr.length - 1) svg.push(`<text x="${cx.toFixed(1)}" y="${bot + 16}" text-anchor="middle" font-size="10">${m.mo.slice(2)}</text>`);
    });
    svg.push(`<polyline fill="none" stroke="var(--emerald)" stroke-width="2.2" points="${netPts.join(' ')}"/>`);
    svg.push(`</svg>`);
    host.innerHTML = svg.join('');
    bindTips(host);

    // Plan MRR concentration chart
    const pHost = document.getElementById('chart-plan-mrr');
    const pRows = dims.plans.map((name, pi) => {
      const grp = fSubs.filter((s) => s[4] === pi);
      const tM = grp.reduce((a, s) => a + s[11], 0);
      const cM = grp.filter((s) => s[10] === 1).reduce((a, s) => a + s[11], 0);
      const ch = grp.filter((s) => s[10] === 1).length;
      const paid = grp.filter((s) => s[7] === 0).length;
      return { name, n: grp.length, paid, ch, tM, cM, sPct: nS ? (grp.length / nS) * 100 : 0, mPct: totalMRR ? (tM / totalMRR) * 100 : 0 };
    });
    const pw2 = 470, ph2 = 225, svg2 = [`<svg viewBox="0 0 ${pw2} ${ph2}" role="img">`];
    pRows.forEach((p, i) => {
      const y = 20 + i * 64;
      const tip = esc(`<strong>${p.name}</strong><div class="tt-row"><span>Subs (${pct(p.sPct)})</span><span>${p.n} (${p.paid} paid)</span></div><div class="tt-row"><span>Total MRR (${pct(p.mPct)})</span><span>${money(p.tM)}</span></div><div class="tt-row"><span>Churned MRR</span><span class="tt-neg">-${money(p.cM)}</span></div><div class="tt-row"><span>Sub Churn %</span><span>${p.n ? pct((p.ch / p.n) * 100) : '0.0%'}</span></div>`);
      svg2.push(`<g class="chart-bar-hit" data-tip="${tip}">`);
      svg2.push(`<text x="4" y="${y + 16}" font-size="12.5" font-weight="700" fill="var(--ink)">${p.name}</text>`);
      svg2.push(`<text x="${pw2 - 4}" y="${y + 16}" text-anchor="end" font-size="11" fill="var(--red)" font-weight="600">Lost ${shortMoney(p.cM)}</text>`);
      svg2.push(`<rect x="4" y="${y + 23}" width="${Math.max(2, (p.sPct / 100) * 280).toFixed(1)}" height="11" rx="3" fill="var(--ink-subtle)" opacity="0.55"/>`);
      svg2.push(`<text x="${((p.sPct / 100) * 280 + 10).toFixed(1)}" y="${y + 32}" font-size="10.2">Subs ${pct(p.sPct)} (${p.n})</text>`);
      svg2.push(`<rect x="4" y="${y + 38}" width="${Math.max(2, (p.mPct / 100) * 280).toFixed(1)}" height="12" rx="3" fill="var(--blue)"/>`);
      svg2.push(`<text x="${((p.mPct / 100) * 280 + 10).toFixed(1)}" y="${y + 48}" font-size="10.5" font-weight="700" fill="var(--blue)">MRR ${pct(p.mPct)} (${shortMoney(p.tM)})</text>`);
      svg2.push(`</g>`);
    });
    svg2.push(`</svg>`);
    pHost.innerHTML = svg2.join('');
    bindTips(pHost);

    // Billing/Lifecycle Slices Table
    const makeSlice = (dim, lbl, fn) => {
      const grp = fSubs.filter(fn);
      const ch = grp.filter((s) => s[10] === 1).length;
      const tM = grp.reduce((a, s) => a + s[11], 0);
      const cM = grp.filter((s) => s[10] === 1).reduce((a, s) => a + s[11], 0);
      return `<tr><td>${dim}</td><td><strong>${lbl}</strong></td><td class="num">${grp.length}</td><td class="num">${ch}</td><td class="num">${grp.length ? pct((ch / grp.length) * 100) : '—'}</td><td class="num">${shortMoney(tM)}</td><td class="num txt-neg">${shortMoney(cM)}</td></tr>`;
    };
    document.querySelector('#table-sub-slices tbody').innerHTML = [
      makeSlice('Billing', 'Monthly', (s) => s[5] === 0),
      makeSlice('Billing', 'Annual', (s) => s[5] === 1),
      makeSlice('Auto-Renew', 'On', (s) => s[6] === 1),
      makeSlice('Auto-Renew', 'Off', (s) => s[6] === 0),
      makeSlice('Type', 'Paid (MRR > $0)', (s) => s[7] === 0),
      makeSlice('Type', 'Trial (MRR = $0)', (s) => s[7] === 1),
      makeSlice('Upgrade', 'Upgraded', (s) => s[8] === 1),
      makeSlice('Downgrade', 'Downgraded', (s) => s[9] === 1),
    ].join('');
  }

  // -------------------------------------------------------------------------
  // Tab 2: Cohorts & Survival
  // -------------------------------------------------------------------------
  function renderCohorts(fSubs) {
    const hs = dims.horizons;
    // Approximate days available from startMonth midpoint (15th) to 2024-12-31
    const snapMs = Date.parse('2024-12-31T00:00:00Z');
    const monthObsDays = dims.months.map((mo) => Math.max(0, Math.round((snapMs - Date.parse(`${mo}-15T00:00:00Z`)) / 86400000)));
    const rows = dims.cohorts.map((cq, ci) => {
      const grp = fSubs.filter((s) => s[3] === ci);
      const cells = hs.map((h) => {
        if (h.days === 0) return grp.length ? 100 : null;
        const elig = grp.filter((s) => monthObsDays[s[1]] >= h.days);
        if (elig.length < 10) return null;
        const surv = elig.filter((s) => s[10] === 0 || s[12] > h.days).length;
        return (surv / elig.length) * 100;
      });
      return { cq, n: grp.length, cells };
    });

    const html = [
      `<table class="heatmap-table"><thead><tr><th class="row-head">Cohort</th>`,
      ...hs.map((h) => `<th>${esc(h.label)}</th>`),
      `</tr></thead><tbody>`,
      ...rows.map((r) => `<tr><th class="row-head">${r.cq} <span class="txt-muted" style="font-weight:400">(n=${r.n})</span></th>${r.cells.map((v) => {
        if (v === null) return `<td><div class="hm-cell"><div class="hm-meta">—</div></div></td>`;
        const cls = v < 84 ? 'hm-neg' : v < 90 ? 'hm-warn' : v < 95 ? 'hm-mid' : 'hm-pos';
        return `<td><div class="hm-cell ${cls}" style="padding:8px 6px"><div class="hm-profit" style="font-size:13px">${v.toFixed(1)}%</div></div></td>`;
      }).join('')}</tr>`),
      `</tbody></table>`,
    ];
    document.getElementById('cohort-heatmap').innerHTML = html.join('');

    // Kaplan-Meier Survival Curve
    const ms = [0, 7, 14, 30, 45, 60, 90, 120, 150, 180, 240, 300, 365, 420, 480, 540, 600];
    const km = (arr) => {
      if (!arr.length) return ms.map((d) => ({ day: d, s: 100 }));
      const eventDays = [...new Set(arr.filter((x) => x[10] === 1).map((x) => x[12]))].sort((a, b) => a - b);
      let S = 1.0;
      const pts = [{ day: 0, s: 1 }];
      for (const d of eventDays) {
        const atRisk = arr.filter((x) => x[12] >= d).length;
        const ev = arr.filter((x) => x[10] === 1 && x[12] === d).length;
        if (atRisk > 0) S *= 1 - ev / atRisk;
        pts.push({ day: d, s: S });
      }
      return ms.map((md) => ({ day: md, s: (([...pts].reverse().find((x) => x.day <= md) || pts[0]).s * 100) }));
    };

    const kmAll = km(fSubs);
    const kmEnt = km(fSubs.filter((s) => s[4] === 0));
    const kmPro = km(fSubs.filter((s) => s[4] === 1));
    const kmBas = km(fSubs.filter((s) => s[4] === 2));

    const host = document.getElementById('chart-km');
    const W = 980, H = 300, ml = 56, mr = 24, mt = 18, h = 232, bot = mt + h, pw = W - ml - mr;
    const minS = 60, maxS = 100;
    const xOf = (d) => ml + (d / 600) * pw;
    const yOf = (s) => mt + ((maxS - Math.max(minS, s)) / (maxS - minS)) * h;
    const svg = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kaplan-Meier Survival Curve">`];
    for (let s = minS; s <= maxS; s += 10) {
      const y = yOf(s);
      svg.push(`<line x1="${ml}" y1="${y.toFixed(1)}" x2="${W - mr}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${s === minS ? '' : '3,3'}"/>`);
      svg.push(`<text x="${ml - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5">${s}%</text>`);
    }
    for (let d = 0; d <= 600; d += 60) {
      const x = xOf(d);
      svg.push(`<line x1="${x.toFixed(1)}" y1="${mt}" x2="${x.toFixed(1)}" y2="${bot}" stroke="var(--border)" stroke-dasharray="3,3"/>`);
      svg.push(`<text x="${x.toFixed(1)}" y="${bot + 17}" text-anchor="middle" font-size="10.5">Day ${d}</text>`);
    }
    const draw = (pts, col, w, dash = '') => {
      const d = pts.map((pt, i) => (i === 0 ? `M ${xOf(pt.day).toFixed(1)} ${yOf(pt.s).toFixed(1)}` : `H ${xOf(pt.day).toFixed(1)} V ${yOf(pt.s).toFixed(1)}`)).join(' ');
      svg.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`);
    };
    draw(kmEnt, 'var(--blue)', 1.8, '5,3');
    draw(kmPro, 'var(--teal)', 1.8, '3,2');
    draw(kmBas, 'var(--amber)', 1.8, '2,2');
    draw(kmAll, 'var(--ink)', 2.8);
    kmAll.forEach((pt) => {
      if ([30, 90, 180, 365, 540].includes(pt.day)) {
        const tip = esc(`<strong>Day ${pt.day} Survival</strong><div class="tt-row"><span>All Filtered</span><span>${pct(pt.s)}</span></div>`);
        svg.push(`<circle class="chart-bar-hit" cx="${xOf(pt.day).toFixed(1)}" cy="${yOf(pt.s).toFixed(1)}" r="4.5" fill="var(--ink)" data-tip="${tip}"/>`);
        svg.push(`<text x="${xOf(pt.day).toFixed(1)}" y="${(yOf(pt.s) - 9).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700">${pct(pt.s)}</text>`);
      }
    });
    svg.push(`</svg>`);
    host.innerHTML = svg.join('');
    bindTips(host);
  }

  // -------------------------------------------------------------------------
  // Tab 3: Churn Drivers & Simulator
  // -------------------------------------------------------------------------
  function renderDrivers(fAccts, fSubs) {
    // Retention ROI Simulator
    const baseSubs = fSubs.filter((s) => s[10] === 1 && (state.simScope === 'all' || (state.simScope === 'ent' ? s[4] === 0 : s[4] > 0)));
    const lostMRR = baseSubs.reduce((sum, s) => sum + s[11], 0);
    const savedMRR = lostMRR * (state.simRed / 100);
    const savedARR = savedMRR * 12;
    const savedGM = savedARR * (state.simGm / 100);

    document.getElementById('sim-red-val').textContent = `${state.simRed}%`;
    document.getElementById('sim-gm-val').textContent = `${state.simGm}%`;
    document.getElementById('sim-results').innerHTML = `
      <div class="sim-kpi highlight"><div class="sim-kpi-label">Saved MRR</div><div class="sim-kpi-val">${shortMoney(savedMRR)}</div><div class="sim-kpi-sub">Of ${shortMoney(lostMRR)} lost MRR (${baseSubs.length} churned subs)</div></div>
      <div class="sim-kpi highlight"><div class="sim-kpi-label">Saved ARR</div><div class="sim-kpi-val">${shortMoney(savedARR)}</div><div class="sim-kpi-sub">Annualized recurring revenue retained</div></div>
      <div class="sim-kpi"><div class="sim-kpi-label">Gross Profit Impact</div><div class="sim-kpi-val">${shortMoney(savedGM)}</div><div class="sim-kpi-sub">At ${state.simGm}% SaaS gross margin</div></div>
      <div class="sim-kpi"><div class="sim-kpi-label">Avg Churned Sub Saved</div><div class="sim-kpi-val">${Math.round(baseSubs.length * (state.simRed / 100))}</div><div class="sim-kpi-sub">Equivalent cancellations prevented</div></div>
    `;

    // CI Bars helper
    const avgCh = fAccts.length ? (fAccts.filter((a) => a[9] === 1).length / fAccts.length) * 100 : 0;
    const renderCI = (hostId, dimArr, colIdx) => {
      const m = new Map();
      fAccts.forEach((a) => {
        const k = dimArr[a[colIdx]];
        if (!m.has(k)) m.set(k, { name: k, n: 0, c: 0 });
        const g = m.get(k); g.n++; if (a[9] === 1) g.c++;
      });
      const list = [...m.values()].map((g) => {
        const [lo, hi] = wilson95(g.c, g.n);
        return { ...g, p: (g.c / g.n) * 100, lo, hi };
      }).sort((a, b) => b.p - a.p);
      const host = document.getElementById(hostId);
      if (!list.length) { host.innerHTML = '<p class="txt-muted">No accounts.</p>'; return; }
      const W = 470, rowH = 38, top = 16, H = top + list.length * rowH + 28, cL = 104, cW = 245, maxP = 55;
      const svg = [`<svg viewBox="0 0 ${W} ${H}" role="img">`];
      [0, 15, 30, 45].forEach((v) => {
        const gx = cL + (v / maxP) * cW;
        svg.push(`<line x1="${gx.toFixed(1)}" y1="${top}" x2="${gx.toFixed(1)}" y2="${top + list.length * rowH}" stroke="var(--border)" stroke-dasharray="${v === 0 ? '' : '3,3'}"/>`);
        svg.push(`<text x="${gx.toFixed(1)}" y="${top + list.length * rowH + 15}" text-anchor="middle" font-size="10">${v}%</text>`);
      });
      const bx = cL + (Math.min(maxP, avgCh) / maxP) * cW;
      svg.push(`<line x1="${bx.toFixed(1)}" y1="${top}" x2="${bx.toFixed(1)}" y2="${top + list.length * rowH}" stroke="var(--ink-subtle)" stroke-dasharray="4,3"/>`);
      list.forEach((r, i) => {
        const y = top + i * rowH, mid = y + 19;
        const col = r.p >= avgCh + 5 ? 'var(--red)' : r.p <= avgCh - 4 ? 'var(--emerald)' : 'var(--blue)';
        const tip = esc(`<strong>${r.name}</strong><div class="tt-row"><span>Churn Rate</span><span>${pct(r.p)} (${r.c}/${r.n})</span></div><div class="tt-row"><span>95% Wilson CI</span><span>${pct(r.lo)} – ${pct(r.hi)}</span></div>`);
        svg.push(`<g class="chart-bar-hit" data-tip="${tip}">`);
        svg.push(`<text x="${cL - 8}" y="${mid + 4}" text-anchor="end" font-size="11.5" font-weight="700" fill="var(--ink)">${esc(r.name)}</text>`);
        svg.push(`<rect x="${cL}" y="${y + 10}" width="${Math.max(2, (r.p / maxP) * cW).toFixed(1)}" height="18" rx="3" fill="${col}" opacity="0.8"/>`);
        const loX = cL + (r.lo / maxP) * cW, hiX = cL + (Math.min(maxP, r.hi) / maxP) * cW;
        svg.push(`<line x1="${loX.toFixed(1)}" y1="${mid}" x2="${hiX.toFixed(1)}" y2="${mid}" stroke="var(--ink)" stroke-width="1.5"/>`);
        svg.push(`<text x="${(hiX + 6).toFixed(1)}" y="${mid + 4}" font-size="10.5" font-weight="700">${pct(r.p)} (${r.c}/${r.n})</text>`);
        svg.push(`</g>`);
      });
      svg.push(`</svg>`);
      host.innerHTML = svg.join('');
      bindTips(host);
    };

    renderCI('chart-ind-ci', dims.industries, 2);
    renderCI('chart-ref-ci', dims.referrals, 3);
    renderCI('chart-ctry-ci', dims.countries, 4);

    document.querySelector('#table-stats tbody').innerHTML = statTests.map((t) => `
      <tr>
        <td><strong>${esc(t.Test)}</strong></td>
        <td class="num">${t.Chi2.toFixed(2)}</td>
        <td class="num">${t.df}</td>
        <td class="num ${t.pValue < 0.1 ? 'txt-warn' : 'txt-muted'}">${t.pValue.toFixed(4)}</td>
        <td>${esc(t.Interpretation)}</td>
      </tr>
    `).join('');
  }

  // -------------------------------------------------------------------------
  // Tab 4: Reasons, SLA & Usage (dataset-wide logs)
  // -------------------------------------------------------------------------
  function renderReasons() {
    document.getElementById('reason-kpis').innerHTML = [
      { l: 'Churn Events Logged', v: lifecycleStats.totalChurnEvents.toLocaleString(), f: 'Spans 352 distinct accounts' },
      { l: 'Post-Upgrade Churn (≤90d)', v: pct(lifecycleStats.postUpPct), f: 'Expansion-then-churn warning' },
      { l: 'Reactivations (Win-backs)', v: pct(lifecycleStats.reactPct), f: 'Previously churned returning' },
      { l: 'Total Refunds / Credits', v: money(lifecycleStats.totalRefunds, 2), f: `Issued on ${lifecycleStats.refundsCount} events (23.7%)` },
    ].map((k) => `<div class="kpi-card"><span class="kpi-label">${k.l}</span><span class="kpi-value">${k.v}</span><span class="kpi-foot">${k.f}</span></div>`).join('');

    const drawSimpleBars = (hostId, list, labelKey, valKey, col) => {
      const host = document.getElementById(hostId);
      const W = 470, rowH = 34, top = 12, H = top + list.length * rowH + 10, cL = 148, cW = 240;
      const maxV = niceMax(Math.max(...list.map((x) => x[valKey])));
      const svg = [`<svg viewBox="0 0 ${W} ${H}" role="img">`];
      list.forEach((r, i) => {
        const y = top + i * rowH;
        const w = (r[valKey] / maxV) * cW;
        const extra = r.refunds !== undefined ? ` · $${Math.round(r.refunds)} ref` : '';
        svg.push(`<text x="${cL - 8}" y="${y + 20}" text-anchor="end" font-size="11.5" font-weight="600" fill="var(--ink)">${esc(r[labelKey])}</text>`);
        svg.push(`<rect x="${cL}" y="${y + 8}" width="${Math.max(2, w).toFixed(1)}" height="18" rx="3" fill="${col}" opacity="0.84"/>`);
        svg.push(`<text x="${(cL + w + 6).toFixed(1)}" y="${y + 20}" font-size="10.5" font-weight="700">${r[valKey]}${extra}</text>`);
      });
      svg.push(`</svg>`);
      host.innerHTML = svg.join('');
    };
    drawSimpleBars('chart-reasons', reasons, 'reason', 'count', 'var(--red)');
    drawSimpleBars('chart-feedback', feedbackDist, 'text', 'count', 'var(--blue)');

    document.querySelector('#table-sla tbody').innerHTML = slaRows.map((r) => `
      <tr>
        <td><strong class="${r.priority === 'urgent' ? 'txt-neg' : ''}">${esc(r.priority.toUpperCase())}</strong></td>
        <td class="num">${r.tickets}</td>
        <td class="num">${r.escalated} (${pct(r.escRatePct)})</td>
        <td class="num ${r.priority === 'urgent' ? 'txt-neg' : ''}">${r.avgResHrs.toFixed(1)}h</td>
        <td class="num ${r.priority === 'urgent' ? 'txt-neg' : ''}">${r.avgFRTMins.toFixed(0)}m</td>
        <td class="num">${pct(r.csatResponsePct)}</td>
        <td class="num">${r.avgCSAT.toFixed(2)}</td>
      </tr>
    `).join('');

    document.querySelector('#table-features tbody').innerHTML = topFeatures.map((f) => `
      <tr>
        <td><code>${esc(f.Feature)}</code></td>
        <td class="num">${f.Events}</td>
        <td class="num">${Number(f['Total Usage Count']).toLocaleString()}</td>
        <td class="num">${f['Avg Duration (Secs)']}</td>
        <td class="num">${f['Total Errors']}</td>
        <td class="num">${f['Errors per Event']}</td>
        <td class="num">${pct(Number(f['Beta Event %']))}</td>
      </tr>
    `).join('');
  }

  // -------------------------------------------------------------------------
  // Tab 5: Accounts & Integrity Audit
  // -------------------------------------------------------------------------
  function renderAccounts(fAccts) {
    const q = state.acctSearch.trim().toLowerCase();
    const list = fAccts
      .filter((a) => state.acctMode === 'all' || (state.acctMode === 'churned' ? a[9] === 1 : a[19] === 1))
      .filter((a) => !q || a[0].toLowerCase().includes(q) || a[1].toLowerCase().includes(q))
      .sort((a, b) => (b[10] + b[11]) - (a[10] + a[11]));

    document.querySelector('#table-accounts tbody').innerHTML = list.slice(0, 40).map((a) => `
      <tr>
        <td><strong>${esc(a[1])}</strong> <span class="txt-muted">(${esc(a[0])})</span></td>
        <td>${esc(dims.industries[a[2]])}</td>
        <td>${esc(dims.referrals[a[3]])}</td>
        <td>${esc(dims.countries[a[4]])}</td>
        <td class="${a[9] === 1 ? 'txt-neg' : 'txt-pos'}">${a[9] === 1 ? 'Churned' : 'Active'}</td>
        <td class="num">${money(a[10])}</td>
        <td class="num ${a[11] > 0 ? 'txt-neg' : ''}">${money(a[11])}</td>
        <td class="num">${a[14]}</td>
        <td class="num">${a[17]}</td>
        <td>${a[19] === 1 ? '<span class="kpi-tag warn">Flag≠Events</span>' : '<span class="txt-muted">OK</span>'}</td>
      </tr>
    `).join('') || `<tr><td colspan="10" class="txt-muted">No matching accounts.</td></tr>`;
  }

  function renderIntegrity() {
    document.querySelector('#table-integrity tbody').innerHTML = integrityRows.map((r) => `
      <tr>
        <td><strong>${esc(r.Table)}</strong></td>
        <td>${esc(r.Check)}</td>
        <td class="num">${Number(r.Finding).toLocaleString()}</td>
        <td><span class="kpi-tag ${r.Severity === 'High' ? 'neg' : r.Severity === 'Medium' ? 'warn' : 'pos'}">${esc(r.Severity)}</span></td>
        <td class="txt-muted">${esc(r.Notes)}</td>
      </tr>
    `).join('');
  }

  function exportFilteredCSV() {
    const { fAccts } = getFiltered();
    const hdr = ['account_id', 'account_name', 'industry', 'referral', 'country', 'plan_tier', 'signup_year', 'seats', 'churned', 'active_mrr', 'churned_mrr', 'tickets', 'churn_events', 'flag_mismatch'];
    const lines = [hdr.join(',')];
    fAccts.forEach((a) => lines.push([a[0], a[1], dims.industries[a[2]], dims.referrals[a[3]], dims.countries[a[4]], dims.plans[a[5]], 2023 + a[6], a[7], a[9] === 1, a[10], a[11], a[14], a[17], a[19] === 1].join(',')));
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ravenstack_accounts_filtered.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  let curAccts = [], curSubs = [];
  function updateAll() {
    const { fAccts, fSubs } = getFiltered();
    curAccts = fAccts; curSubs = fSubs;
    document.getElementById('scope-pill').textContent = `${fAccts.length} / 500 accounts · ${fSubs.length.toLocaleString()} subs`;
    renderOverview(fAccts, fSubs);
    renderCohorts(fSubs);
    renderDrivers(fAccts, fSubs);
    renderAccounts(fAccts);
  }

  // Wiring
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-btn').forEach((b) => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${t}`));
      hideTip();
    });
  });

  ['industry', 'referral', 'country', 'plan', 'year'].forEach((f) => {
    document.getElementById(`filter-${f}`).addEventListener('change', (e) => { state[f] = e.target.value; updateAll(); });
  });
  document.getElementById('btn-reset').addEventListener('click', () => {
    ['industry', 'referral', 'country', 'plan', 'year'].forEach((f) => { state[f] = 'ALL'; document.getElementById(`filter-${f}`).value = 'ALL'; });
    updateAll();
  });
  document.getElementById('btn-export-csv').addEventListener('click', exportFilteredCSV);
  document.getElementById('btn-print').addEventListener('click', () => window.print());
  document.getElementById('btn-theme').addEventListener('click', () => setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

  const syncSim = (clearPreset = true) => {
    if (clearPreset) document.querySelectorAll('.preset-group .chip-btn').forEach((b) => b.classList.remove('active'));
    state.simRed = Number(document.getElementById('sim-red').value);
    state.simGm = Number(document.getElementById('sim-gm').value);
    state.simScope = document.getElementById('sim-scope').value;
    renderDrivers(curAccts, curSubs);
  };
  document.getElementById('sim-red').addEventListener('input', () => syncSim(true));
  document.getElementById('sim-gm').addEventListener('input', () => syncSim(true));
  document.getElementById('sim-scope').addEventListener('change', () => syncSim(true));
  document.querySelectorAll('.preset-group .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-group .chip-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('sim-red').value = btn.getAttribute('data-red');
      document.getElementById('sim-scope').value = btn.getAttribute('data-scope');
      syncSim(false);
    });
  });

  document.querySelectorAll('#acct-filter-group .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#acct-filter-group .chip-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.acctMode = btn.getAttribute('data-amode');
      renderAccounts(curAccts);
    });
  });
  document.getElementById('acct-search').addEventListener('input', (e) => { state.acctSearch = e.target.value; renderAccounts(curAccts); });

  const urlTab = new URLSearchParams(window.location?.search || '').get('tab');
  if (urlTab) {
    const tBtn = document.querySelector(`.tab-btn[data-tab="${urlTab}"]`);
    if (tBtn) tBtn.click();
  }
  renderReasons();
  renderIntegrity();
  updateAll();
})();
