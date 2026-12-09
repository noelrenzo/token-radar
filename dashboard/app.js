(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var app = $('#main'), frame = $('#table-frame'), dialog = $('#detail'), detail = $('#detail-content');
  var state = { query: '', category: 'all', view: 'all', sort: 'rank', direction: 1, basket: [], budget: 1000 };
  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    if (Math.abs(n) >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function pct(n) { return n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function age(n) { return n == null ? 'Unknown' : n >= 365 ? (n / 365).toFixed(1) + 'y' : n + 'd'; }
  function fixed(n, digits) { return n == null || !isFinite(n) ? 'n/a' : n.toFixed(digits); }
  function renderValidation() {
    var v = D.age_validation, fit = D.age_fit;
    var host = $('#validation-results'); host.replaceChildren();
    var table = node('table', 'validation-table'), head = node('thead'), hr = node('tr');
    ['VALIDATION / TERM', 'MEDIAN ABS ERROR', 'SPEARMAN RANK'].forEach(function (x) { hr.appendChild(node('th', '', x)); });
    head.appendChild(hr); table.appendChild(head);
    var body = node('tbody');
    [['LOO · no age', v.median_abs_error_pct_no_age, v.spearman_no_age], ['LOO · full age', v.median_abs_error_pct_with_age, v.spearman_with_age], ['5-fold · no age', v.fivefold.median_abs_error_pct_no_age, v.fivefold.spearman_no_age], ['5-fold · full age', v.fivefold.median_abs_error_pct_with_age, v.fivefold.spearman_with_age], ['5-fold · nested age', v.nested_age.median_abs_error_pct, v.nested_age.spearman]].forEach(function (row) {
      var tr = node('tr'); tr.appendChild(node('td', '', row[0]));
      tr.appendChild(node('td', '', row[1] == null ? 'n/a' : row[1].toFixed(1) + '%'));
      tr.appendChild(node('td', '', fixed(row[2], 3))); body.appendChild(tr);
    });
    table.appendChild(body); host.appendChild(table);
    var errorHelp = v.age_improved_median_error === null ? 'did not change the measured median error' : v.age_improved_median_error ? 'lowered the measured median error' : 'raised the measured median error';
    var rankHelp = v.age_improved_rank_correlation === null ? 'did not change measured rank correlation' : v.age_improved_rank_correlation ? 'raised measured rank correlation' : 'lowered measured rank correlation';
    var f = v.fivefold, foldError = f.median_abs_error_pct_with_age < f.median_abs_error_pct_no_age ? 'lowered' : 'raised', foldRank = f.spearman_with_age > f.spearman_no_age ? 'raised' : 'lowered';
    var n = v.nested_age, counts = Object.keys(n.selection_counts).filter(function (key) { return n.selection_counts[key] > 0; }).map(function (key) { return key + '×' + n.selection_counts[key]; }).join(', ');
    var nestedErrorEffect = n.median_abs_error_pct < f.median_abs_error_pct_no_age ? 'lowered' : 'raised', nestedRankEffect = n.spearman > f.spearman_no_age ? 'raised' : 'lowered';
    $('#age-result').textContent = 'On ' + v.sample_size + ' leave-one-out token peers, full age ' + errorHelp + ' and ' + rankHelp + '. The five-fold holdout selects age shrinkage inside each training fold (selected: ' + counts + '); against no age, it ' + nestedErrorEffect + ' median error (' + fixed(n.median_abs_error_pct, 2) + '% vs ' + fixed(f.median_abs_error_pct_no_age, 2) + '%) and ' + nestedRankEffect + ' rank correlation (' + fixed(n.spearman, 3) + ' vs ' + fixed(f.spearman_no_age, 3) + '). These are cross-sectional checks on this snapshot, not a future-market guarantee.';
    var curve = D.size_fit;
    $('#age-fit-summary').textContent = 'Huber size curve: log(mcap) = ' + curve.intercept.toFixed(3) + ' + ' + curve.slope.toFixed(3) + ' × centered log(TVL), fitted on ' + curve.peer_count + ' token peers (R² ' + fixed(curve.r_squared, 3) + '). Age OLS slope ' + fit.raw_beta.toFixed(4) + ' × nested shrinkage ' + fit.shrinkage.toFixed(2) + ' = applied slope ' + fit.beta.toFixed(4) + ', centered at ' + Math.round(fit.center_age_days).toLocaleString() + ' listed days (n=' + fit.sample_size + ').';
    $('#bootstrap-note').textContent = D.bootstrap.interval_percent + '% seeded rank band from ' + D.bootstrap.replicates + ' value-peer resamples · token-record model fixed · seed ' + D.bootstrap.seed + '.';
    var o = D.odds_validation;
    var oddsEffect = o.peer_brier_improved === null ? 'The peer rate did not change measured Brier score.' : o.peer_brier_improved ? 'The peer rate lowered Brier error versus the global base rate.' : 'The peer rate raised Brier error versus the global base rate.';
    $('#odds-summary').textContent = 'Nested five-fold holdout across ' + o.sample_size + ' protocols (' + o.tokenized_count + ' with a token recorded), with regularization selected inside each training fold (median C=' + o.selected_c + '): Brier ' + fixed(o.brier_global, 3) + ' for a training-fold base rate vs ' + fixed(o.brier_peer, 3) + ' for the multifeature record model; within-fold AUC ' + fixed(o.auc_global, 3) + ' vs ' + fixed(o.auc_peer, 3) + '. Each board rate is out of fold, excluding its own record label. Inputs are category, first listed chain, TVL tier, listing-age band and seven-day-growth band plus continuous TVL, age and growth. ' + oddsEffect + ' This models token records in this snapshot, not future issuance.';
    var gas = D.gas_estimates;
    $('#gas-note').textContent = 'Planning gas per transaction: Ethereum $' + gas.ethereum_l1 + ' · EVM L2 $' + gas.evm_l2 + ' · Polygon $' + gas.polygon + ' · Solana $' + gas.solana + ' · BNB $' + gas.bnb_chain + ' · Avalanche $' + gas.avalanche + ' · Sui/Aptos $' + gas.sui_aptos + ' · Tron $' + gas.tron + ' · other $' + gas.other + '. Estimates are static, not live quotes.';
  }
  function node(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function set(id, text) { $(id).textContent = text; }
  function renderFarmBasket() {
    var chosen = state.basket.map(function (slug) { return D.rows.find(function (r) { return r.slug === slug; }); }).filter(Boolean).sort(function (a, b) { return a.rank - b.rank; });
    var capital = chosen.reduce(function (s, r) { return s + r.farm_working_capital_usd; }, 0);
    var fees = chosen.reduce(function (s, r) { return s + r.farm_fee_estimate_usd; }, 0);
    var days = chosen.reduce(function (m, r) { return Math.max(m, r.farm_days); }, 0);
    set('#farm-capital', money(capital)); set('#farm-fees', money(fees)); set('#farm-total', money(capital + fees));
    set('#farm-days', days + (days === 1 ? ' day' : ' days'));
    var fit = $('#farm-fit');
    fit.className = 'planner-status' + (capital + fees > state.budget ? ' over-budget' : chosen.length ? ' within-budget' : '');
    fit.textContent = !chosen.length ? 'ADD PLANS TO COMPARE' : capital + fees > state.budget ? money(capital + fees - state.budget) + ' OVER LIMIT' : money(state.budget - capital - fees) + ' REMAINING';
    var list = $('#farm-list'); list.replaceChildren();
    if (!chosen.length) { list.appendChild(node('div', 'farm-empty', 'Your queue is empty. Open a protocol card and add a plan to compare its budget.')); return; }
    chosen.forEach(function (r) {
      var item = node('article', 'farm-row'), info = node('div', 'farm-row-info');
      info.appendChild(node('b', '', String(r.rank).padStart(2, '0') + ' / ' + r.name));
      info.appendChild(node('span', '', money(r.farm_working_capital_usd) + ' capital + ' + money(r.farm_fee_estimate_usd) + ' fees · ' + r.farm_days + ' days'));
      var remove = node('button', 'farm-remove', 'REMOVE'); remove.type = 'button'; remove.setAttribute('aria-label', 'Remove ' + r.name + ' from field plan');
      remove.addEventListener('click', function () { state.basket = state.basket.filter(function (slug) { return slug !== r.slug; }); renderFarmBasket(); });
      item.appendChild(info); item.appendChild(remove); list.appendChild(item);
    });
  }
  function setup() {
    set('#asof', D.as_of);
    set('#model-version', D.model_version);
    set('#global-multiple', D.global_multiple.toFixed(2) + '×');
    set('#count-board', D.board_size);
    set('#count-watchlist', D.watchlist_size);
    set('#count-early', D.early_size);
    set('#count-peers', D.peer_count);
    set('#tab-all-count', D.board_size);
    set('#floor-m', Math.round(D.floor_usd / 1e6));
    set('#coverage-copy', D.accounting.snapshot_protocols + ' protocols screened · ' + D.accounting.ranked_no_token + ' ranked (' + D.watchlist_size + ' on watchlist) · ' + D.accounting.token_recorded + ' token records · ' + D.accounting.no_token_set_aside + ' no-token records set aside.');
    set('#source-copy', D.source);
    renderValidation();
    $('#farm-budget').addEventListener('input', function (e) { state.budget = Math.max(0, Number(e.target.value) || 0); renderFarmBasket(); });
    renderFarmBasket();
    var categories = Array.from(new Set(D.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    categories.forEach(function (name) { var opt = node('option', '', name); opt.value = name; $('#category').appendChild(opt); });
    $('#search').addEventListener('input', function (e) { state.query = e.target.value.trim().toLowerCase(); render(); });
    $('#category').addEventListener('change', function (e) { state.category = e.target.value; render(); });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.view = b.getAttribute('data-view');
        document.querySelectorAll('[data-view]').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        render();
      });
    });
    $('.dialog-close').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    var params = new URLSearchParams(window.location.search);
    if (['all', 'watchlist', 'early', 'live'].indexOf(params.get('view')) >= 0) {
      state.view = params.get('view');
      document.querySelectorAll('[data-view]').forEach(function (b) {
        var active = b.getAttribute('data-view') === state.view;
        b.classList.toggle('active', active); b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (params.has('category')) { state.category = params.get('category'); $('#category').value = state.category; }
    render();
    var selected = params.get('detail');
    if (selected) {
      var found = D.rows.find(function (r) { return r.slug === selected; });
      if (found) openDetails(found, false);
    }
    app.setAttribute('aria-busy', 'false');
  }
  function filtered() {
    var list = state.view === 'live' ? D.live : D.rows;
    return list.filter(function (r) {
      if (state.view === 'watchlist' && !r.is_watchlist) return false;
      if (state.view === 'early' && r.is_watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (!state.query) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(state.query) >= 0;
    });
  }
  function sorted(list) {
    var live = state.view === 'live';
    return list.slice().sort(function (a, b) {
      var key = state.sort, av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d == null ? -Infinity : a.change_7d; bv = b.change_7d == null ? -Infinity : b.change_7d; }
      else if (key === 'value') { av = live ? (a.mcap_usd || 0) : a.implied_value_usd; bv = live ? (b.mcap_usd || 0) : b.implied_value_usd; }
      else { av = live ? (a.mcap_usd || 0) : a.rank; bv = live ? (b.mcap_usd || 0) : b.rank; }
      if (av < bv) return -state.direction;
      if (av > bv) return state.direction;
      return a.slug.localeCompare(b.slug);
    });
  }
  function sortButton(label, key) {
    var th = node('th'); var b = node('button', '', label);
    b.type = 'button'; b.addEventListener('click', function () {
      if (state.sort === key) state.direction *= -1;
      else { state.sort = key; state.direction = key === 'name' ? 1 : -1; }
      render();
    }); th.appendChild(b); return th;
  }
  function buildTable(list) {
    var live = state.view === 'live';
    if (!list.length) {
      var empty = node('div', 'empty-state'); empty.appendChild(node('b', '', 'No matching protocols'));
      empty.appendChild(node('span', '', 'Try another search term or clear the category filter.')); return empty;
    }
    var table = node('table'), head = node('thead'), trh = node('tr');
    trh.appendChild(node('th', '', live ? 'RANK' : 'RANK / BAND'));
    trh.appendChild(sortButton('PROTOCOL', 'name'));
    trh.appendChild(sortButton('TVL', 'tvl'));
    trh.appendChild(sortButton('7D TVL', 'growth'));
    trh.appendChild(sortButton(live ? 'MARKET CAP' : 'RECORD-WEIGHTED VALUE', 'value'));
    trh.appendChild(node('th', '', live ? 'RECORD' : 'PEER SIGNAL'));
    trh.appendChild(node('th', '', live ? 'STATUS' : 'SET'));
    head.appendChild(trh); table.appendChild(head);
    var body = node('tbody');
    var max = Math.max(1, list[0].implied_value_usd || list[0].mcap_usd || 1);
    list.forEach(function (r) {
      var tr = node('tr'); tr.tabIndex = 0; tr.setAttribute('role', 'button');
      tr.setAttribute('aria-label', 'Open details for ' + r.name);
      tr.addEventListener('click', function () { openDetails(r, live); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetails(r, live); } });
      var rankCell = node('td', 'cell-rank');
      rankCell.appendChild(node('span', 'rank-main', live ? '—' : String(r.rank).padStart(2, '0')));
      if (!live) rankCell.appendChild(node('span', 'rank-band', String(r.rank_low) + '–' + String(r.rank_high)));
      tr.appendChild(rankCell);
      var protocol = node('td', 'cell-protocol');
      protocol.appendChild(node('div', 'protocol-name', r.name));
      protocol.appendChild(node('div', 'protocol-sub', (r.category || 'Uncategorized') + ' · ' + ((r.chains || []).slice(0, 2).join(', ') || 'Chain not listed')));
      tr.appendChild(protocol);
      tr.appendChild(node('td', '', money(r.tvl_usd)));
      var change = node('td', r.change_7d > 0 ? 'positive' : r.change_7d < 0 ? 'negative' : '', pct(r.change_7d)); tr.appendChild(change);
      var value = node('td', 'value-cell');
      var amount = live ? r.mcap_usd : r.implied_value_usd;
      var bar = node('span', 'bar-track'); var fill = node('i'); fill.style.width = Math.max(4, Math.min(100, Math.round((amount || 0) / max * 100))) + '%'; bar.appendChild(fill); value.appendChild(bar);
      value.appendChild(node('span', 'value-main', money(amount)));
      if (!live) value.appendChild(node('div', 'value-range', money(r.implied_low_usd) + ' — ' + money(r.implied_high_usd)));
      tr.appendChild(value);
      tr.appendChild(node('td', live ? '' : 'confidence ' + r.confidence, live ? (r.mcap_usd == null ? 'No cap listed' : 'Market cap') : Math.round(r.peer_token_rate * 100) + '% snapshot record rate · ' + r.peer_count + ' value comps'));
      var badge = node('td'); badge.appendChild(node('span', r.is_watchlist ? 'pill watch' : 'pill', live ? 'TOKEN LIVE' : r.is_watchlist ? 'WATCHLIST' : 'EARLY')); tr.appendChild(badge);
      body.appendChild(tr);
    });
    table.appendChild(body); return table;
  }
  function render() {
    var list = sorted(filtered());
    frame.replaceChildren(buildTable(list));
    $('#result-count').textContent = list.length + ' ' + (state.view === 'live' ? 'live token records' : 'protocols shown');
  }
  function openDetails(r, live) {
    detail.replaceChildren();
    detail.appendChild(node('div', 'dialog-kicker', live ? 'LIVE TOKEN · SNAPSHOT RECORD' : (r.is_watchlist ? 'WATCHLIST FLOOR' : 'OFF-WATCHLIST CANDIDATE') + ' · RANK ' + String(r.rank).padStart(2, '0')));
    detail.appendChild(node('h2', 'detail-title', r.name));
    detail.appendChild(node('div', 'detail-sub', (r.category || 'Uncategorized') + ' · ' + ((r.chains || []).join(', ') || 'Chain not listed') + ' · first listed ' + age(r.age_days)));
    if (live) {
      var liveBanner = node('div', 'live-banner', 'TOKEN IS RECORDED · Market data shown as supplied by the snapshot.'); detail.appendChild(liveBanner);
      var stats = node('div', 'detail-stats');
      [['Market cap', money(r.mcap_usd)], ['TVL', money(r.tvl_usd)], ['7d TVL change', pct(r.change_7d)]].forEach(function (x) { var d = node('div'); d.appendChild(node('small', '', x[0])); d.appendChild(node('b', '', x[1])); stats.appendChild(d); });
      detail.appendChild(stats);
      detail.appendChild(node('p', 'model-note', 'This protocol is shown for context and is not part of the pre-token value ranking.'));
    } else {
      var stats2 = node('div', 'detail-stats');
      [['Record-weighted value', money(r.implied_value_usd)], ['Conditional cap estimate', money(r.conditional_launch_value_usd)], ['Snapshot record prevalence', Math.round(r.peer_token_rate * 100) + '%'], ['TVL', money(r.tvl_usd)], ['Days since listed', r.days_since_listed == null ? 'Unknown' : r.days_since_listed.toLocaleString()], ['TVL change · 7d', pct(r.change_7d)], ['Fitted peer multiple', r.peer_multiple.toFixed(2) + '×'], ['Age multiplier', r.age_multiplier.toFixed(3) + '×'], [r.peer_basis + ' value comps', r.peer_count], ['80% bootstrap rank', r.rank_low + '–' + r.rank_high], ['Confidence', r.confidence]].forEach(function (x) { var d = node('div'); d.appendChild(node('small', '', x[0])); d.appendChild(node('b', x[0] === 'Record-weighted value' ? 'detail-value' : '', x[1])); stats2.appendChild(d); });
      detail.appendChild(stats2);
      var range = node('div', 'range-block'); range.appendChild(node('b', '', money(r.implied_low_usd) + ' — ' + money(r.implied_high_usd)));
      range.appendChild(node('p', '', 'Range uses the fitted curve’s 25th–75th percentiles of held-out peer residuals, scaled by the snapshot record-prevalence estimate. It is a snapshot-derived ranking estimate, not a token-price forecast.')); detail.appendChild(range);
      detail.appendChild(node('h3', 'detail-section-title', 'FARMING RESEARCH PLAN · 5 STEPS'));
      var add = node('button', 'farm-add', state.basket.indexOf(r.slug) >= 0 ? 'ADDED TO FIELD PLAN' : 'ADD TO FIELD PLAN'); add.type = 'button'; add.setAttribute('aria-pressed', state.basket.indexOf(r.slug) >= 0 ? 'true' : 'false');
      add.addEventListener('click', function () { if (state.basket.indexOf(r.slug) < 0) state.basket.push(r.slug); renderFarmBasket(); add.textContent = 'ADDED TO FIELD PLAN'; add.setAttribute('aria-pressed', 'true'); });
      detail.appendChild(add);
      var ol = node('ol', 'steps'); (r.farm_steps || []).forEach(function (text) { ol.appendChild(node('li', '', text)); }); detail.appendChild(ol);
      detail.appendChild(node('h3', 'detail-section-title', 'WHY THIS ESTIMATE'));
      detail.appendChild(node('p', 'model-note', 'A Huber size curve estimates conditional market cap from tokenized peers. A regularized model summarizes token-record prevalence from category, chain, TVL, listing age and recent growth; it does not predict future issuance. The audit reports held-out value error, rank correlation and token-record Brier/AUC. Seven-day TVL change has a capped ' + Math.round(D.model.growth_weight * 100) + '% weight.'));
    }
    if (!dialog.open) dialog.showModal();
  }
  setup();
})();
