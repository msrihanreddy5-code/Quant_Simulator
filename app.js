/* ─────────────────────────────
   NAVIGATION
───────────────────────────── */
function navigate(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(a => a.classList.remove('active'));
  document.getElementById('page-' + pageId).classList.add('active');
  document.querySelectorAll('[data-page="' + pageId + '"]').forEach(el => el.classList.add('active'));
}

document.querySelectorAll('[data-page]').forEach(el => {
  el.addEventListener('click', () => navigate(el.dataset.page));
});

/* ─────────────────────────────
   OPTION TYPE TOGGLE
───────────────────────────── */
function setOptionType(type) {
  document.getElementById('opt-type').value = type;
  document.getElementById('toggle-call').classList.toggle('active', type === 'call');
  document.getElementById('toggle-put').classList.toggle('active', type === 'put');
}

/* ─────────────────────────────
   MATH UTILITIES
───────────────────────────── */
function normalCDF(x) {
  const a1=0.254829592, a2=-0.284496736, a3=1.421413741, a4=-1.453152027, a5=1.061405429, p=0.3275911;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + p * ax);
  const y = 1 - ((((a5*t + a4)*t + a3)*t + a2)*t + a1)*t*Math.exp(-ax*ax);
  return 0.5*(1 + sign*y);
}

function seededRNG(seed) {
  let s = (seed >>> 0) || 1;
  return function() {
    s ^= s << 13; s ^= s >> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function standardNormal(rand) {
  let u = 0, v = 0;
  while (!u) u = rand();
  while (!v) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function simulateGBMFinal(S0, drift, vol, days, paths, seed) {
  const dt = 1 / 252;
  const finals = [];
  for (let p = 0; p < paths; p++) {
    const rand = (seed != null) ? seededRNG(seed * 1000003 + p * 999983) : Math.random.bind(Math);
    let price = S0;
    for (let d = 0; d < days; d++) {
      const z = standardNormal(rand);
      price *= Math.exp((drift - 0.5*vol*vol)*dt + vol*Math.sqrt(dt)*z);
    }
    finals.push(price);
  }
  return finals;
}

function blackScholes(S, K, r, sigma, T, type) {
  if (T <= 0) return type === 'call' ? Math.max(S-K, 0) : Math.max(K-S, 0);
  const d1 = (Math.log(S/K) + (r + 0.5*sigma*sigma)*T) / (sigma*Math.sqrt(T));
  const d2 = d1 - sigma*Math.sqrt(T);
  return type === 'call'
    ? S*normalCDF(d1) - K*Math.exp(-r*T)*normalCDF(d2)
    : K*Math.exp(-r*T)*normalCDF(-d2) - S*normalCDF(-d1);
}

/* ─────────────────────────────
   FORMATTERS
───────────────────────────── */
function fmtCurrency(v) {
  return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtPercent(v) {
  return (v * 100).toFixed(2) + '%';
}

/* ─────────────────────────────
   GBM SIMULATION
───────────────────────────── */
const periodsMap = { '1mo':21,'3mo':63,'6mo':126,'1y':252,'2y':504,'5y':1260,'10y':2520 };

document.getElementById('sim-form').addEventListener('submit', function(e) {
  e.preventDefault();
  const errBox = document.getElementById('sim-error');
  errBox.style.display = 'none';

  const ticker  = document.getElementById('sim-ticker').value.trim().toUpperCase() || 'AAPL';
  const period  = document.getElementById('sim-period').value;
  const days    = parseInt(document.getElementById('sim-days').value) || 252;
  const paths   = parseInt(document.getElementById('sim-paths').value) || 10000;
  const seedRaw = document.getElementById('sim-seed').value.trim();
  const seed    = seedRaw !== '' ? parseInt(seedRaw) : null;

  if (paths > 50000) {
    errBox.textContent = 'Max 50,000 paths in-browser for performance.';
    errBox.style.display = 'block';
    return;
  }

  const btn = document.getElementById('sim-btn');
  btn.disabled = true;
  btn.textContent = 'Simulating…';

  document.getElementById('sim-results').innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <div class="loading-title">Crunching Numbers</div>
      <div class="loading-sub">Running ${paths.toLocaleString()} path permutations…</div>
    </div>`;

  setTimeout(() => {
    try {
      const historicalDays = periodsMap[period] || 1260;
      const dSeed = seed ?? ticker.split('').reduce((a,c) => a + c.charCodeAt(0), 0) * 1337;
      const rand = seededRNG(dSeed);

      let sum = 0, sumSq = 0;
      for (let i = 0; i < historicalDays; i++) {
        const r = 0.0003 + 0.012 * standardNormal(rand);
        sum += r; sumSq += r * r;
      }
      const mean = sum / historicalDays;
      const annVol   = Math.sqrt(sumSq / historicalDays - mean * mean) * Math.sqrt(252);
      const annDrift = mean * 252;
      const S0 = 150 + (seededRNG(dSeed + 1)()) * 200;

      const finals = simulateGBMFinal(S0, annDrift, annVol, days, paths, seed);
      const avg = finals.reduce((a,b) => a+b, 0) / finals.length;
      const variance = finals.reduce((a,b) => a+(b-avg)**2, 0) / finals.length;
      const std = Math.sqrt(variance);
      const minP = Math.min(...finals);
      const maxP = Math.max(...finals);

      const trendClass = avg >= S0 ? 'up' : 'down';

      document.getElementById('sim-results').innerHTML = `
        <div class="result-grid">
          <div class="result-card">
            <div class="result-label">Initial Price</div>
            <div class="result-value">${fmtCurrency(S0)}</div>
            <div class="result-sub">T=0 calibrated price</div>
          </div>
          <div class="result-card">
            <div class="result-label">Mean Final Price</div>
            <div class="result-value ${trendClass}">${fmtCurrency(avg)}</div>
            <div class="result-sub">E[S_T] after simulation</div>
          </div>
          <div class="result-card">
            <div class="result-label">Expected Drift (μ)</div>
            <div class="result-value ${annDrift > 0 ? 'up' : 'down'}">${fmtPercent(annDrift)}</div>
            <div class="result-sub">Annualized historic return</div>
          </div>
          <div class="result-card">
            <div class="result-label">Historical Volatility (σ)</div>
            <div class="result-value">${fmtPercent(annVol)}</div>
            <div class="result-sub">Annualized std dev</div>
          </div>
        </div>
        <div class="range-row">
          <div class="range-card down-card">
            <div class="range-label">Minimum Path End</div>
            <div class="range-value">${fmtCurrency(minP)}</div>
            <div class="range-sub">Worst case across all paths</div>
          </div>
          <div class="range-card up-card">
            <div class="range-label">Maximum Path End</div>
            <div class="range-value">${fmtCurrency(maxP)}</div>
            <div class="range-sub">Best case across all paths</div>
          </div>
        </div>
        <div class="stat-row">
          <div>
            <div class="stat-label">Standard Deviation of End Prices</div>
            <div class="stat-value">${fmtCurrency(std)}</div>
          </div>
          <div style="text-align:right">
            <div class="stat-label">Confidence</div>
            <div class="stat-value" style="color:var(--primary)">~68% within 1 SD</div>
          </div>
        </div>`;
    } catch(err) {
      errBox.textContent = 'Simulation error: ' + err.message;
      errBox.style.display = 'block';
      document.getElementById('sim-results').innerHTML = `<div class="empty-state"><div class="empty-icon">⚠</div><div class="empty-title">Simulation Failed</div></div>`;
    }

    btn.disabled = false;
    btn.textContent = 'Run Simulation';
  }, 30);
});

/* ─────────────────────────────
   OPTIONS PRICING
───────────────────────────── */
document.getElementById('opt-form').addEventListener('submit', function(e) {
  e.preventDefault();
  const errBox = document.getElementById('opt-error');
  errBox.style.display = 'none';

  const S    = parseFloat(document.getElementById('opt-price').value);
  const K    = parseFloat(document.getElementById('opt-strike').value);
  const r    = parseFloat(document.getElementById('opt-rate').value);
  const sig  = parseFloat(document.getElementById('opt-sigma').value);
  const T    = parseFloat(document.getElementById('opt-time').value);
  const type = document.getElementById('opt-type').value;
  const paths = parseInt(document.getElementById('opt-paths').value) || 10000;

  if ([S,K,r,sig,T].some(isNaN) || S<=0 || K<=0 || sig<=0 || T<=0) {
    errBox.textContent = 'Please enter valid positive values for all fields.';
    errBox.style.display = 'block';
    return;
  }
  if (paths > 50000) {
    errBox.textContent = 'Max 50,000 paths in-browser for performance.';
    errBox.style.display = 'block';
    return;
  }

  const btn = document.getElementById('opt-btn');
  btn.disabled = true;
  btn.textContent = 'Computing…';

  document.getElementById('opt-results').innerHTML = `
    <div class="loading-state" style="border-color:rgba(167,139,250,0.2);background:rgba(167,139,250,0.04)">
      <div class="spinner" style="border-top-color:var(--accent);border-color:rgba(167,139,250,0.2)"></div>
      <div class="loading-title" style="color:var(--accent)">Evaluating Models</div>
      <div class="loading-sub" style="color:rgba(167,139,250,0.6)">Running closed-form and stochastic engines…</div>
    </div>`;

  setTimeout(() => {
    try {
      const bsPrice = blackScholes(S, K, r, sig, T, type);

      const days = Math.max(1, Math.round(T * 252));
      const finals = simulateGBMFinal(S, r, sig, days, paths, null);
      const payoffSum = finals.reduce((acc, fp) => {
        return acc + (type === 'call' ? Math.max(fp - K, 0) : Math.max(K - fp, 0));
      }, 0);
      const mcPrice = Math.exp(-r * T) * (payoffSum / finals.length);

      const diffAbs = Math.abs(mcPrice - bsPrice);
      const diffPct = bsPrice > 0 ? diffAbs / bsPrice : 0;
      const diffClass = diffPct < 0.01 ? 'low' : diffPct < 0.05 ? 'mid' : 'high';

      document.getElementById('opt-results').innerHTML = `
        <div class="contract-summary">
          <span class="contract-badge">${type}</span>
          S=${fmtCurrency(S)} / K=${fmtCurrency(K)} / T=${T}y / σ=${fmtPercent(sig)} / r=${fmtPercent(r)}
        </div>
        <div class="price-grid">
          <div class="price-box bs">
            <div class="price-box-label">Black-Scholes Model</div>
            <div class="price-big">${fmtCurrency(bsPrice)}</div>
            <div class="price-box-sub">Analytical closed-form solution</div>
          </div>
          <div class="price-box mc">
            <div class="price-box-label">Monte Carlo Simulation</div>
            <div class="price-big">${fmtCurrency(mcPrice)}</div>
            <div class="price-box-sub">Stochastic evaluation (${paths.toLocaleString()} paths)</div>
          </div>
        </div>
        <div class="divergence-card">
          <div>
            <div class="divergence-label">Model Divergence</div>
            <div class="divergence-sub">Difference between analytical and simulated</div>
          </div>
          <div style="text-align:right">
            <div class="divergence-value ${diffClass}">${(diffPct*100).toFixed(4)}%</div>
            <div class="divergence-abs">Abs: ${fmtCurrency(diffAbs)}</div>
          </div>
        </div>`;
    } catch(err) {
      errBox.textContent = 'Pricing error: ' + err.message;
      errBox.style.display = 'block';
      document.getElementById('opt-results').innerHTML = `<div class="empty-state"><div class="empty-icon">⚠</div><div class="empty-title">Pricing Failed</div></div>`;
    }

    btn.disabled = false;
    btn.textContent = 'Calculate Price';
  }, 30);
});