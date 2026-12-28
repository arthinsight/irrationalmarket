/* /screens/fno/ — F&O v2: 3-tab layout (F&O Desk, Symbol Levels, All F&O Stocks).
 *
 * Tab 1 (F&O Desk): reads `data/screens_fno.json`.fut_scan and .opt_scan — signal cards for the
 * futures breakout scanner and option early breakout scanner. All fields are whitelisted in
 * fno_public.py; nothing here can show a field the producer did not publish.
 *
 * Tab 2 (Symbol Levels): the per-stock deep-dive. Reads data/fno/<SYM>.json.
 *
 * Tab 3 (All F&O Stocks): the full 207-stock scanner table. Reads .rows from screens_fno.json.
 *
 * Pinned file of the `screens` unit (shell_release.RENDERERS).
 */
(function () {
  'use strict';
  var CFG = window.__FNO__ || {}, UP = CFG.up || '../../';
  var MINUS = '\u2212';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }
  function fmt(v, dp) {
    if (!isNum(v)) { return '\u2014'; }
    v = Number(v);
    var s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return (v < 0 ? MINUS : '') + s;
  }
  function signed(v, dp, suffix) {
    if (!isNum(v)) { return '\u2014'; }
    v = Number(v);
    var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + fmt(v, dp) + (suffix || '') + '</span>';
  }
  function day(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1]) : '\u2014';
  }
  function dayShort(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + ' ' + MON[Number(m[2]) - 1]) : '';
  }

  /* ═══════════════════ TAB MANAGEMENT ═══════════════════ */
  var TABS = ['desk', 'levels', 'all'];
  var activeTab = 'desk';
  function switchTab(id) {
    activeTab = id;
    TABS.forEach(function (t) {
      var pane = $('fno-pane-' + t);
      var btn = $('fno-tab-' + t);
      if (pane) { pane.classList.toggle('active', t === id); }
      if (btn) { btn.classList.toggle('active', t === id); }
    });
  }
  function wireTabBar() {
    var bar = $('fno-tabs');
    if (!bar) { return; }
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tab]');
      if (btn) { switchTab(btn.getAttribute('data-tab')); }
    });
  }

  /* ═══════════════════ TAB 1: F&O DESK ═══════════════════ */

  function tierPill(tier) {
    if (tier === 'A+') { return '<span class="fno-pill sync">A+</span>'; }
    if (tier === 'A') { return '<span class="fno-pill info">A</span>'; }
    return '';
  }
  function sidePill(side) {
    if (!side) { return ''; }
    var up = side === 'LONG' || side === 'UP';
    return '<span class="fno-pill ' + (up ? 'bull' : 'bear') + '">' + esc(side) + '</span>';
  }
  function syncPill(sync) {
    return sync ? '<span class="fno-pill sync">OI Sync</span>' : '';
  }
  function profilePill(p) {
    if (!p) { return ''; }
    return '<span class="fno-pill flat">' + esc(p) + '</span>';
  }

  function futSignalCard(r, type) {
    var side_cls = r.side === 'LONG' ? 'up' : 'dn';
    var border = type === 'fresh' ? 'fresh' : side_cls;
    var pills = sidePill(r.side) + tierPill(r.tier) + syncPill(r.oi_trend_sync) + profilePill(r.oi_profile);
    var detail = '';
    if (type === 'fresh' || type === 'active') {
      detail = '<div class="fsc-row"><span class="fsc-k">Entry</span>' + esc(dayShort(r.entry_date)) +
        ' \u20B9' + fmt(r.entry_px, 1) + '</div>' +
        '<div class="fsc-row"><span class="fsc-k">Current</span>\u20B9' + fmt(r.current_px, 1) + '</div>' +
        '<div class="fsc-row"><span class="fsc-k">Range</span>' + fmt(r.range_pct, 1) + '% (' +
        fmt(r.oi_build_pct, 1) + '% OI build)</div>' +
        '<div class="fsc-row"><span class="fsc-k">Days</span>' + fmt(r.days_held, 0) + ' held, ' +
        fmt(r.days_left, 0) + ' left</div>';
    } else if (type === 'watchlist') {
      detail = '<div class="fsc-row"><span class="fsc-k">Current</span>\u20B9' + fmt(r.current_px, 1) + '</div>' +
        '<div class="fsc-row"><span class="fsc-k">Trigger</span>\u20B9' + fmt(r.trigger_px, 1) +
        ' (' + signed(r.dist_to_trigger_pct, 1, '%') + ')</div>' +
        '<div class="fsc-row"><span class="fsc-k">Range</span>' + fmt(r.range_pct, 1) + '% (' +
        fmt(r.oi_build_pct, 1) + '% OI build)</div>';
    } else if (type === 'anchor_radar') {
      detail = '<div class="fsc-row"><span class="fsc-k">OI start</span>' + esc(dayShort(r.start_date)) +
        ' (' + fmt(r.days_coiling, 0) + 'd coiling)</div>' +
        '<div class="fsc-row"><span class="fsc-k">Trigger</span>\u20B9' + fmt(r.trigger_px, 1) +
        ' (' + signed(r.dist_to_trigger_pct, 1, '%') + ')</div>';
    } else if (type === 'anchor_active') {
      detail = '<div class="fsc-row"><span class="fsc-k">OI start</span>' + esc(dayShort(r.start_date)) +
        ' (' + fmt(r.days_coiling, 0) + 'd coiling)</div>' +
        '<div class="fsc-row"><span class="fsc-k">Entry</span>' + esc(dayShort(r.entry_date)) +
        ' \u20B9' + fmt(r.entry_px, 1) + '</div>' +
        '<div class="fsc-row"><span class="fsc-k">Days</span>' + fmt(r.days_held, 0) + ' held, ' +
        fmt(r.days_left, 0) + ' left</div>';
    }
    var context = '';
    if (r.cli_entering) { context += '<span class="fno-pill info">Clients entering</span>'; }
    if (isNum(r.pct_mwpl) && Number(r.pct_mwpl) > 50) { context += '<span class="fno-pill warn">MWPL ' + fmt(r.pct_mwpl, 0) + '%</span>'; }
    if (isNum(r.delivery_pct) && Number(r.delivery_pct) > 40) { context += '<span class="fno-pill flat">Del ' + fmt(r.delivery_pct, 0) + '%</span>'; }

    return '<button type="button" class="fsc ' + border + '" data-sym="' + esc(r.symbol) + '">' +
      '<div class="fsc-top"><b>' + esc(r.symbol) + '</b><div class="fsc-pills">' + pills + '</div></div>' +
      detail +
      (context ? '<div class="fsc-ctx">' + context + '</div>' : '') +
      '</button>';
  }

  function optSignalCard(r) {
    var border = r.is_fresh_today ? 'fresh' : (r.direction === 'UP' ? 'up' : r.direction === 'DN' ? 'dn' : 'fo');
    var pills = '';
    if (r.direction) { pills += sidePill(r.direction === 'UP' ? 'LONG' : 'SHORT'); }
    if (r.opt_type) { pills += '<span class="fno-pill fo">' + esc(r.opt_type) + '</span>'; }
    if (r.kind === 'INDEX') { pills += '<span class="fno-pill flat">INDEX</span>'; }
    var detail = '';
    if (r.has_strict) {
      detail = '<div class="fsc-row"><span class="fsc-k">Break</span>' + esc(dayShort(r.break_date)) +
        ' at \u20B9' + fmt(r.break_fut, 1) + ' (DTE ' + fmt(r.break_dte, 0) + ')</div>' +
        '<div class="fsc-row"><span class="fsc-k">Current</span>\u20B9' + fmt(r.cur_fut, 1) +
        ' (DTE ' + fmt(r.cur_dte, 0) + ')</div>' +
        '<div class="fsc-row"><span class="fsc-k">Skew</span>' + esc(r.skew_confirm) + '</div>';
    } else if (r.watch_sig) {
      detail = '<div class="fsc-row"><span class="fsc-k">Watch</span>' + esc(dayShort(r.watch_date)) +
        ' (DTE ' + fmt(r.watch_dte, 0) + ')</div>' +
        '<div class="fsc-row"><span class="fsc-k">Current</span>\u20B9' + fmt(r.cur_fut, 1) + '</div>';
    } else {
      detail = '<div class="fsc-row"><span class="fsc-k">Near edge</span>' + esc(r.nearest_edge_side) +
        ' ' + fmt(r.nearest_edge_pct, 1) + '%</div>' +
        '<div class="fsc-row"><span class="fsc-k">Current</span>\u20B9' + fmt(r.cur_fut, 1) + '</div>';
    }
    var box = '';
    if (isNum(r.box_lo) && isNum(r.box_hi) && isNum(r.cur_fut)) {
      var lo = Number(r.box_lo), hi = Number(r.box_hi), cur = Number(r.cur_fut);
      var span = Math.max(hi - lo, 1);
      var pad = span * 0.15;
      var vlo = lo - pad, vhi = hi + pad, vspan = vhi - vlo;
      var bL = Math.max(0, (lo - vlo) / vspan * 100);
      var bR = Math.max(0, (vhi - hi) / vspan * 100);
      var pct = Math.max(0, Math.min(100, (cur - vlo) / vspan * 100));
      var dotC = cur > hi ? '#dc2626' : cur < lo ? '#15803d' : '#1d4ed8';
      box = '<div class="fsc-box"><div class="fsc-bar">' +
        '<div class="fsc-band" style="left:' + bL.toFixed(1) + '%;right:' + bR.toFixed(1) + '%"></div>' +
        '<div class="fsc-dot" style="left:' + pct.toFixed(1) + '%;background:' + dotC + '"></div>' +
        '</div><div class="fsc-blbl"><span>' + fmt(lo, 0) + '</span><span>' + fmt(hi, 0) + '</span></div></div>';
    }
    return '<button type="button" class="fsc ' + border + '" data-sym="' + esc(r.symbol) + '">' +
      '<div class="fsc-top"><b>' + esc(r.symbol) + '</b><div class="fsc-pills">' + pills + '</div></div>' +
      detail + box + '</button>';
  }

  function renderSection(containerId, cards, emptyMsg) {
    var el = $(containerId);
    if (!el) { return; }
    el.innerHTML = cards.length ? cards.join('') : '<p class="fno-empty">' + esc(emptyMsg) + '</p>';
  }

  function renderDesk(data) {
    var fs = data.fut_scan, os = data.opt_scan;
    var asof = $('fno-desk-asof');
    if (asof) { asof.textContent = fs ? 'as of ' + day(fs.as_of) : (os ? 'as of ' + day(os.as_of) : ''); }

    /* Pulse counts */
    var c = (fs && fs.counts) || {};
    var setN = function (id, v) { var e = $(id); if (e) { e.textContent = isNum(v) ? String(v) : '\u2014'; } };
    setN('fno-p-fresh', c.fresh);
    setN('fno-p-active', c.active);
    setN('fno-p-watch', c.watchlist);
    setN('fno-p-anchor', ((c.anchored_radar || 0) + (c.anchored_active || 0)) || null);
    setN('fno-p-opt', os ? ((os.active_early || []).length + (os.watch_early || []).length) : null);

    /* Fut scanner sections */
    if (fs) {
      renderSection('fno-fresh-cards',
        (fs.fresh || []).map(function (r) { return futSignalCard(r, 'fresh'); }),
        'No new breakout signals today.');
      renderSection('fno-active-cards',
        (fs.active || []).map(function (r) { return futSignalCard(r, 'active'); }),
        'No active positions.');
      renderSection('fno-watch-cards',
        (fs.watchlist || []).map(function (r) { return futSignalCard(r, 'watchlist'); }),
        'No stocks currently coiling.');
      var anchorCards = (fs.anchored_radar || []).map(function (r) { return futSignalCard(r, 'anchor_radar'); })
        .concat((fs.anchored_active || []).map(function (r) { return futSignalCard(r, 'anchor_active'); }));
      renderSection('fno-anchor-cards', anchorCards, 'No OI-anchored signals.');
    }

    /* Option scanner section */
    if (os) {
      var optInfo = $('fno-opt-info');
      if (optInfo) {
        optInfo.textContent = 'Expiry ' + day(os.active_expiry) + ' \u00B7 ' + fmt(os.active_dte, 0) + ' days left';
      }
      var optCards = (os.fresh || []).concat(os.active_early || []).concat(os.watch_early || []);
      renderSection('fno-opt-cards',
        optCards.map(function (r) { return optSignalCard(r); }),
        'No option breakout signals this cycle.');
    }
  }

  /* ═══════════════════ TAB 3: ALL F&O STOCKS (existing scanner) ═══════════════════ */
  var ROWS = [], state = { f: 'all', q: '', sort: null, dir: -1 };
  function regimeTag(r) {
    if (r.oi_regime === 'UPTREND OI') { return '<span class="fno-tag up">UPTREND OI</span>'; }
    if (r.oi_regime === 'DOWNTREND OI') { return '<span class="fno-tag down">DOWNTREND OI</span>'; }
    return '<span class="fno-day">' + esc(r.day_regime || '\u2014') + '</span>';
  }
  function flagTags(flags) {
    return (flags || []).length ? flags.map(function (f) { return '<span class="fno-tag flag">' + esc(f) + '</span>'; }).join('')
                                : '\u2014';
  }

  var SCOLS = [
    ['symbol', 'Symbol', 'sym'], ['spot', 'Spot', 'n1'], ['ret_20d', '20D %', 'pct'],
    ['vs_50dma', 'vs 50D %', 'pct'], ['vs_200dma', 'vs 200D %', 'pct'], ['oi_regime', 'OI regime', 'reg'],
    ['cycles_held', 'Cycles', 'n0'], ['oi_retained_pct', 'OI ret %', 'n1'], ['fut_oi_rank', 'FUT OI rank', 'n1'],
    ['cli_mwpl', 'Cli MWPL %', 'n1'], ['cli_rank', 'Cli rank', 'n1'], ['pcr_oi', 'PCR', 'n2'],
    ['deliv_20d', 'Deliv 20D %', 'n1'], ['net_opt_cr', 'Mo net opt (Cr)', 'sgn1'],
    ['del_val_month_cr', 'Mo del val (Cr)', 'sgn1']
  ];
  function isNumKind(k) { return k !== 'sym' && k !== 'reg' && k !== 'txt' && k !== 'flags'; }
  function cell(c, r) {
    var v = r[c[0]], k = c[2];
    if (k === 'sym') {
      return '<td><a class="fno-sym" href="?sym=' + encodeURIComponent(r.symbol) + '">' + esc(r.symbol) + '</a></td>';
    }
    if (k === 'reg') { return '<td>' + regimeTag(r) + '</td>'; }
    if (k === 'flags') { return '<td>' + flagTags(r.flags) + '</td>'; }
    if (k === 'pct') { return '<td class="num">' + signed(v, 1, '%') + '</td>'; }
    if (k === 'sgn1') { return '<td class="num">' + signed(v, 1) + '</td>'; }
    if (k === 'n2') { return '<td class="num">' + fmt(v, 2) + '</td>'; }
    if (k === 'n0') { return '<td class="num">' + (isNum(v) && Number(v) > 0 ? fmt(v, 0) : '\u2014') + '</td>'; }
    return '<td class="num">' + fmt(v, 1) + '</td>';
  }
  function head(id, cols, sortable) {
    $(id).innerHTML = cols.map(function (c) {
      var arr = sortable && state.sort === c[0] ? '<span class="fno-arr">' + (state.dir < 0 ? '\u25BC' : '\u25B2') + '</span>' : '';
      return '<th' + (isNumKind(c[2]) ? ' class="num"' : '') + (sortable ? ' data-k="' + c[0] + '"' : '') +
        ' scope="col">' + esc(c[1]) + arr + '</th>';
    }).join('');
  }
  function rowHtml(cols, r) {
    return '<tr data-sym="' + esc(r.symbol) + '">' + cols.map(function (c) { return cell(c, r); }).join('') + '</tr>';
  }
  function renderScanner() {
    var q = state.q.toUpperCase();
    var out = ROWS.filter(function (r) {
      if (state.f === 'up' && r.oi_regime !== 'UPTREND OI') { return false; }
      if (state.f === 'down' && r.oi_regime !== 'DOWNTREND OI') { return false; }
      if (state.f === 'extra' && !r.is_extraordinary) { return false; }
      if (q && String(r.symbol).toUpperCase().indexOf(q) < 0) { return false; }
      return true;
    });
    if (state.sort) {
      var k = state.sort, d = state.dir;
      out = out.slice().sort(function (a, b) {
        var x = a[k], y = b[k];
        if (k === 'symbol' || k === 'oi_regime') {
          return d * String(x || '').localeCompare(String(y || ''));
        }
        var nx = isNum(x), ny = isNum(y);
        if (!nx && !ny) { return 0; }
        if (!nx) { return 1; }
        if (!ny) { return -1; }
        return d * (Number(x) - Number(y));
      });
    }
    head('fno-scan-h', SCOLS, true);
    $('fno-count').textContent = out.length + ' of ' + ROWS.length + ' stocks';
    $('fno-scan-b').innerHTML = out.length ? out.map(function (r) { return rowHtml(SCOLS, r); }).join('')
      : '<tr><td colspan="' + SCOLS.length + '">No stocks match these filters.</td></tr>';
  }

  function renderAllTab(data) {
    ROWS = (data && data.rows) || [];
    var up = ROWS.filter(function (r) { return r.oi_regime === 'UPTREND OI'; }).length;
    var down = ROWS.filter(function (r) { return r.oi_regime === 'DOWNTREND OI'; }).length;
    $('fno-all-asof').textContent = data && data.as_of ? 'as of ' + day(data.as_of) : '';
    $('fno-n-up').textContent = String(up);
    $('fno-n-down').textContent = String(down);
    $('fno-n-all').textContent = String(ROWS.length);
    renderScanner();
    window.__FNO_ROWS__ = ROWS;
    document.dispatchEvent(new CustomEvent('fno:rows', { detail: ROWS }));
  }

  function wireTab3() {
    $('fno-f').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) { return; }
      [].forEach.call(this.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      state.f = b.getAttribute('data-f');
      renderScanner();
    });
    $('fno-q').addEventListener('input', function () { state.q = this.value || ''; renderScanner(); });
    $('fno-scan-h').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-k]');
      if (!th) { return; }
      var k = th.getAttribute('data-k');
      if (state.sort === k) { state.dir = -state.dir; } else { state.sort = k; state.dir = (k === 'symbol' || k === 'oi_regime') ? 1 : -1; }
      renderScanner();
    });
  }

  /* ═══════════════════ TAB 2: SYMBOL LEVELS (existing deep-dive) ═══════════════════ */
  var DD = { sym: null, data: null, charts: [], cache: {}, req: 0 };

  function token(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }
  function alpha(hex, a) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) { return hex; }
    var n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function palette() {
    return {
      spot: token('--info', '#2563eb'), d50: token('--warn', '#d97706'), d200: token('--mut', '#475569'),
      foi: token('--good', '#059669'), cli: token('--g500', '#64748b'), good: token('--good', '#059669'),
      bad: token('--bad', '#dc2626'), flow: token('--hl', '#2563eb'), line: token('--line', 'rgba(15,23,42,.08)'),
      text: token('--mut', '#475569')
    };
  }
  var MARK = {
    LB: { t: 'Long build-up', shape: 'arrowUp', pos: 'belowBar', c: 'good' },
    SB: { t: 'Short build-up', shape: 'arrowDown', pos: 'aboveBar', c: 'bad' },
    SC: { t: 'Short covering', shape: 'circle', pos: 'belowBar', c: 'good' },
    LU: { t: 'Long unwinding', shape: 'circle', pos: 'aboveBar', c: 'bad' },
    OIX_UP: { t: 'OI expansion, uptrend', shape: 'square', pos: 'belowBar', c: 'spot' },
    OIX_DN: { t: 'OI expansion, downtrend', shape: 'square', pos: 'aboveBar', c: 'd50' }
  };
  function buildup(pchg, doi, pctOi) {
    if (!isNum(pchg) || !isNum(doi) || !isNum(pctOi) || Math.abs(Number(pctOi)) <= 3) { return null; }
    var up = Number(pchg) >= 0, add = Number(doi) >= 0;
    return up && add ? 'LB' : !up && add ? 'SB' : up ? 'SC' : 'LU';
  }
  function buildupTag(code) {
    return code ? '<span class="fno-tag ' + code.toLowerCase() + '">' + MARK[code].t + '</span>' : '\u2014';
  }

  var MCOLS = [
    ['exp', 'Expiry', 'exp'], ['foi_m', 'FUT OI (M)', 'n2'], ['cli', 'Cli MWPL %', 'n1'],
    ['mm_oi_chg', 'M-M OI %', 'pct'], ['ret', 'Ret %', 'pct'], ['vwap', 'VWAP', 'n1'],
    ['ce_itm_atm', 'CE ITM/ATM (Cr)', 'sgn1'], ['ce_otm', 'CE OTM (Cr)', 'sgn1'],
    ['pe_itm_atm', 'PE ITM/ATM (Cr)', 'sgn1'], ['pe_otm', 'PE OTM (Cr)', 'sgn1'],
    ['net_opt', 'Net opt PE\u2212CE (Cr)', 'sgn1'], ['del_val', 'Del val (Cr)', 'sgn1'],
    ['fmwpl', 'FUT MWPL %', 'n1'], ['flags', 'Activity flags', 'flags']
  ];
  var DCOLS = [
    ['date', 'Date', 'date'], ['spot', 'Spot', 'n1'], ['pchg', '% chg', 'pct'], ['vwap', 'VWAP', 'n1'],
    ['pct_oi', '% OI chg', 'pct'], ['cli_mwpl', 'Cli MWPL %', 'n1'], ['fut_mwpl', 'FUT MWPL %', 'n1'],
    ['deliv_pct', 'Deliv %', 'n1'], ['del_val_cr', 'Del val (Cr)', 'sgn1'], ['ce_day', 'CE (Cr)', 'sgn1'],
    ['pe_day', 'PE (Cr)', 'sgn1'], ['net_opt', 'Net opt (Cr)', 'sgn1'], ['buildup', 'OI build-up', 'bu']
  ];
  function ddCell(c, r) {
    var v = r[c[0]], k = c[2];
    if (k === 'exp') {
      return '<td><b>' + esc(day(v)) + '</b>' + (r.is_cur ? ' <span class="fno-tag live">Live</span>' : '') + '</td>';
    }
    if (k === 'date') { return '<td>' + esc(day(v)) + '</td>'; }
    if (k === 'bu') { return '<td>' + buildupTag(v) + '</td>'; }
    return cell(c, r);
  }
  function ddHead(id, cols) {
    $(id).innerHTML = cols.map(function (c) {
      return '<th' + (isNumKind(c[2]) && c[2] !== 'exp' && c[2] !== 'date' && c[2] !== 'bu' ? ' class="num"' : '') +
        ' scope="col">' + esc(c[1]) + '</th>';
    }).join('');
  }

  function dropCharts() {
    DD.charts.forEach(function (ch) { try { ch.remove(); } catch (e) { /* already gone */ } });
    DD.charts = [];
  }
  function series(dates, vals) {
    var out = [];
    for (var i = 0; i < dates.length; i++) {
      if (isNum(vals && vals[i])) { out.push({ time: dates[i], value: Number(vals[i]) }); }
    }
    return out;
  }
  function chartOpts(P, leftScale) {
    var LC = window.LightweightCharts;
    return {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: P.text, fontFamily: 'Inter, sans-serif' },
      grid: { vertLines: { color: P.line }, horzLines: { color: P.line } },
      rightPriceScale: { borderColor: P.line },
      leftPriceScale: { visible: leftScale !== false, borderColor: P.line },
      timeScale: { borderColor: P.line },
      crosshair: { mode: LC.CrosshairMode.Normal },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true }
    };
  }
  function cycleCum(c) {
    var del = [], opt = [], cur, rd = 0, ro = 0;
    for (var i = 0; i < c.dates.length; i++) {
      var ex = c.exp ? c.exp[i] : null;
      if (ex !== cur) { cur = ex; rd = 0; ro = 0; }
      if (isNum(c.del_val_cr[i])) { rd += Number(c.del_val_cr[i]); }
      if (isNum(c.net_opt[i])) { ro += Number(c.net_opt[i]); }
      del.push(Math.round(rd * 10) / 10);
      opt.push(Math.round(ro * 10) / 10);
    }
    return { del: del, opt: opt };
  }
  function tkey(t) {
    if (typeof t === 'string') { return t; }
    if (t && t.year) { return t.year + '-' + ('0' + t.month).slice(-2) + '-' + ('0' + t.day).slice(-2); }
    if (typeof t === 'number') { return new Date(t * 1000).toISOString().slice(0, 10); }
    return null;
  }
  function unit(v, dp, suf) { return isNum(v) ? fmt(v, dp) + suf : '\u2014'; }
  function sw(color, dashed) {
    return '<i style="background:' + color + (dashed ? ';opacity:.7' : '') + '"></i>';
  }

  function renderCharts(c) {
    dropCharts();
    var LC = window.LightweightCharts;
    if (!LC || !c || !(c.dates || []).length) {
      $('fno-lg-px').textContent = LC ? 'No chart data for this stock.' : 'Charts could not load.';
      $('fno-lg-flow').textContent = '';
      return;
    }
    var P = palette(), idx = {};
    c.dates.forEach(function (d, i) { idx[d] = i; });
    var cum = cycleCum(c);

    var px = LC.createChart($('fno-ch-px'), chartOpts(P, false));
    var sSpot = px.addLineSeries({ color: P.spot, lineWidth: 2, priceScaleId: 'right', priceLineVisible: false,
                                   priceFormat: { type: 'price', precision: 1, minMove: 0.1 } });
    var s50 = px.addLineSeries({ color: P.d50, lineWidth: 1, lineStyle: LC.LineStyle.Dashed, priceScaleId: 'right',
                                 priceLineVisible: false, lastValueVisible: false });
    var s200 = px.addLineSeries({ color: P.d200, lineWidth: 1, lineStyle: LC.LineStyle.Dotted, priceScaleId: 'right',
                                  priceLineVisible: false, lastValueVisible: false });
    px.priceScale('right').applyOptions({ scaleMargins: { top: 0.05, bottom: 0.37 } });
    sSpot.setData(series(c.dates, c.spot));
    s50.setData(series(c.dates, c.dma50));
    s200.setData(series(c.dates, c.dma200));
    var marks = (c.markers || []).filter(function (m) { return MARK[m.regime] && idx[m.time] !== undefined; })
      .sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; })
      .map(function (m) { var k = MARK[m.regime]; return { time: m.time, position: k.pos, shape: k.shape, color: P[k.c] }; });
    sSpot.setMarkers(marks);
    var sFoi = px.addLineSeries({ color: P.foi, lineWidth: 2, priceScaleId: 'left', priceLineVisible: false,
                                  priceFormat: { type: 'price', precision: 2, minMove: 0.01 } });
    px.priceScale('left').applyOptions({ visible: false, scaleMargins: { top: 0.70, bottom: 0.03 } });
    sFoi.setData(series(c.dates, c.fut_oi_m));
    var sCli = px.addLineSeries({ color: P.cli, lineWidth: 2, lineStyle: LC.LineStyle.Dotted, priceScaleId: 'cli',
                                  priceLineVisible: false, lastValueVisible: false });
    px.priceScale('cli').applyOptions({ visible: false, scaleMargins: { top: 0.70, bottom: 0.03 } });
    sCli.setData(series(c.dates, c.cli_mwpl));
    px.timeScale().fitContent();

    var fl = LC.createChart($('fno-ch-flow'), chartOpts(P));
    var sDel = fl.addHistogramSeries({ priceScaleId: 'right', priceLineVisible: false,
                                       priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sDel.setData(c.dates.map(function (d, i) {
      return { time: d, value: cum.del[i], color: alpha(cum.del[i] >= 0 ? P.good : P.bad, 0.55) };
    }));
    var sOpt = fl.addLineSeries({ color: P.flow, lineWidth: 2, priceScaleId: 'left', priceLineVisible: false,
                                  priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sOpt.setData(series(c.dates, cum.opt));
    fl.timeScale().fitContent();
    DD.charts = [px, fl];

    var markAt = {};
    (c.markers || []).forEach(function (m) { if (MARK[m.regime]) { markAt[m.time] = m; } });
    function legends(t) {
      var i = idx[t];
      if (i === undefined) { return; }
      var m = markAt[t];
      $('fno-lg-px').innerHTML = '<b>' + esc(day(t)) + '</b>' +
        sw(P.spot) + 'Spot <b>\u20B9' + fmt(c.spot[i], 1) + '</b>' +
        sw(P.d50, 1) + '50D \u20B9' + fmt(c.dma50[i], 1) + sw(P.d200, 1) + '200D \u20B9' + fmt(c.dma200[i], 1) +
        sw(P.foi) + 'FUT OI <b>' + unit(c.fut_oi_m[i], 2, 'M') + '</b>' + sw(P.cli, 1) + 'Cli MWPL <b>' + unit(c.cli_mwpl[i], 1, '%') + '</b>' +
        (m ? ' \u00B7 <b>' + MARK[m.regime].t + '</b> \u0394OI ' + signed(m.doi_m, 2, 'M') + ' (' + signed(m.pct_oi, 1, '%') + ')' : '');
      $('fno-lg-flow').innerHTML = '<b>' + esc(day(t)) + '</b>' +
        (c.exp && c.exp[i] ? ' <span>(expiry ' + esc(day(c.exp[i])) + ')</span>' : '') +
        sw(alpha(P.good, 0.55)) + 'Delivery this expiry <b>\u20B9' + fmt(cum.del[i], 0) + ' Cr</b> (day \u20B9' + fmt(c.del_val_cr[i], 0) + ' Cr)' +
        sw(P.flow) + 'Net option flow PE\u2212CE <b>\u20B9' + fmt(cum.opt[i], 0) + ' Cr</b>';
    }
    legends(c.dates[c.dates.length - 1]);

    var lock = false;
    function syncRange(a, b) {
      a.timeScale().subscribeVisibleLogicalRangeChange(function (r) {
        if (lock || !r) { return; }
        lock = true; b.timeScale().setVisibleLogicalRange(r); lock = false;
      });
    }
    syncRange(px, fl);
    syncRange(fl, px);
    var xlock = false;
    function syncCross(src, dst, dstSeries, val) {
      src.subscribeCrosshairMove(function (p) {
        if (xlock) { return; }
        xlock = true;
        var t = p && p.time ? tkey(p.time) : null;
        if (!t || idx[t] === undefined) {
          dst.clearCrosshairPosition();
          legends(c.dates[c.dates.length - 1]);
        } else {
          legends(t);
          var v = val(idx[t]);
          if (isNum(v) && dst.setCrosshairPosition) { dst.setCrosshairPosition(Number(v), t, dstSeries); }
        }
        xlock = false;
      });
    }
    syncCross(px, fl, sDel, function (i) { return cum.del[i]; });
    syncCross(fl, px, sSpot, function (i) { return c.spot[i]; });

    var used = {};
    (c.markers || []).forEach(function (m) { if (MARK[m.regime]) { used[m.regime] = 1; } });
    var arrow = { arrowUp: '\u25B2', arrowDown: '\u25BC', circle: '\u25CF', square: '\u25A0' };
    $('fno-key-px').innerHTML = Object.keys(MARK).filter(function (k) { return used[k]; }).map(function (k) {
      return '<span style="color:' + P[MARK[k].c] + '">' + arrow[MARK[k].shape] + '</span> ' + MARK[k].t;
    }).join(' &nbsp; ') + (Object.keys(used).length ? ' &nbsp;\u00B7&nbsp; ' : '') +
      'Markers flag days of heavy change in futures OI. Top: spot (right scale). Bottom band: FUT OI in million shares and client MWPL % (values in the legend above).';
  }

  function dailyRows(c, exp) {
    var out = [];
    if (!c || !c.exp) { return out; }
    for (var i = c.dates.length - 1; i >= 0; i--) {
      if (c.exp[i] !== exp) { continue; }
      out.push({ date: c.dates[i], spot: c.spot[i], pchg: c.pchg[i], vwap: c.vwap[i], pct_oi: c.pct_oi[i],
                 cli_mwpl: c.cli_mwpl[i], fut_mwpl: c.fut_mwpl[i], deliv_pct: c.deliv_pct[i],
                 del_val_cr: c.del_val_cr[i], ce_day: c.ce_day[i], pe_day: c.pe_day[i], net_opt: c.net_opt[i],
                 buildup: buildup(c.pchg[i], c.doi_m[i], c.pct_oi[i]) });
    }
    return out;
  }
  function renderDaily(exp) {
    var c = DD.data && DD.data.chart, rows = dailyRows(c, exp);
    $('fno-exp').value = exp;
    [].forEach.call(document.querySelectorAll('#fno-mon-b tr[data-exp]'), function (tr) {
      tr.classList.toggle('fno-sel', tr.getAttribute('data-exp') === exp);
    });
    ddHead('fno-day-h', DCOLS);
    $('fno-day-count').textContent = rows.length ? rows.length + (rows.length === 1 ? ' session' : ' sessions') : '';
    $('fno-day-b').innerHTML = rows.length
      ? rows.map(function (r) { return '<tr>' + DCOLS.map(function (col) { return ddCell(col, r); }).join('') + '</tr>'; }).join('')
      : '<tr><td colspan="' + DCOLS.length + '">No daily rows for this expiry.</td></tr>';
  }
  function renderMonthly(mon) {
    var rows = (mon || []).slice().reverse();
    ddHead('fno-mon-h', MCOLS);
    $('fno-mon-b').innerHTML = rows.length
      ? rows.map(function (m) {
          return '<tr data-exp="' + esc(m.exp) + '">' + MCOLS.map(function (col) { return ddCell(col, m); }).join('') + '</tr>';
        }).join('')
      : '<tr><td colspan="' + MCOLS.length + '">No expiry history for this stock.</td></tr>';
    $('fno-exp').innerHTML = rows.map(function (m) {
      return '<option value="' + esc(m.exp) + '">' + esc(day(m.exp)) + (m.is_cur ? ' (live)' : '') + '</option>';
    }).join('');
    return rows.length ? rows[0].exp : null;
  }
  function renderHero(d) {
    var s = d.summary || {};
    $('fno-dd-sym').textContent = DD.sym;
    $('fno-dd-asof').textContent = d.as_of ? 'as of ' + day(d.as_of) : '';
    $('fno-dd-spot').textContent = isNum(s.spot) ? '\u20B9' + fmt(s.spot, 1) : '\u2014';
    $('fno-dd-reg').innerHTML = regimeTag(s);
    $('fno-dd-cli').textContent = isNum(s.cli_mwpl) ? fmt(s.cli_mwpl, 1) + '%' + (isNum(s.cli_rank) ? ' (' + fmt(s.cli_rank, 0) + ')' : '') : '\u2014';
    $('fno-dd-foi').textContent = isNum(s.fut_oi_rank) ? fmt(s.fut_oi_rank, 0) : '\u2014';
    $('fno-dd-pcr').textContent = fmt(s.pcr_oi, 2);
    var exp = (s.oi_expansion || []).map(dayShort).filter(Boolean);
    $('fno-dd-note').innerHTML = s.oi_regime
      ? 'In the ' + esc(s.oi_regime) + ' regime since <b>' + esc(day(s.entry_date)) + '</b>' +
        (isNum(s.entry_px) ? ' (ref \u20B9' + fmt(s.entry_px, 1) + ')' : '') +
        (isNum(s.cycles_held) && Number(s.cycles_held) > 0 ? ', ' + fmt(s.cycles_held, 0) + ' expiry cycle' + (Number(s.cycles_held) === 1 ? '' : 's') : '') +
        '; ' + (s.oi_regime === 'DOWNTREND OI' ? 'price change' : 'change') + ' since start ' + signed(s.hold_ret_pct, 1, '%') +
        (isNum(s.oi_retained_pct) ? '; OI retained ' + fmt(s.oi_retained_pct, 1) + '%' : '') +
        (exp.length ? '. OI expansion: ' + esc(exp.join(', ')) + '.' : '.')
      : '';
  }
  function renderStock(d) {
    DD.data = d;
    renderHero(d);
    try { renderCharts(d.chart); } catch (e) { dropCharts(); $('fno-lg-px').textContent = 'Charts could not load.'; }
    var latest = renderMonthly(d.monthly);
    if (latest) { renderDaily(latest); } else { ddHead('fno-day-h', DCOLS); $('fno-day-b').innerHTML = ''; }
    $('fno-dd').hidden = false;
    switchTab('levels');
  }
  function loadStock(sym) {
    if (DD.cache[sym]) { return Promise.resolve(DD.cache[sym]); }
    return fetch(UP + 'data/fno/' + encodeURIComponent(sym) + '.json').then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    }).then(function (d) { DD.cache[sym] = d; return d; });
  }
  function showStock(sym, scroll) {
    var my = ++DD.req;
    DD.sym = sym;
    if (history.replaceState) {
      history.replaceState(null, '', location.pathname + '?sym=' + encodeURIComponent(sym) + location.hash);
    }
    return loadStock(sym).then(function (d) {
      if (my !== DD.req) { return; }
      renderStock(d);
      if (scroll) { $('fno-dd').scrollIntoView({ behavior: smooth(), block: 'start' }); }
    }).catch(function () {
      if (my !== DD.req) { return; }
      DD.data = null;
      dropCharts();
      $('fno-dd-sym').textContent = sym;
      $('fno-dd-note').textContent = 'History for ' + sym + ' could not load. Please try again.';
      $('fno-dd').hidden = false;
      switchTab('levels');
    });
  }
  function smooth() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function initPicker(syms, rowOf) {
    var inp = $('fno-dd-q'), list = $('fno-dd-list'), hits = [], active = -1;
    function close() { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); active = -1; }
    function mark(sym, q) {
      var i = q ? sym.indexOf(q) : -1;
      return i < 0 ? esc(sym) : esc(sym.slice(0, i)) + '<mark>' + esc(sym.slice(i, i + q.length)) + '</mark>' + esc(sym.slice(i + q.length));
    }
    function paint() {
      [].forEach.call(list.children, function (li, i) {
        li.setAttribute('aria-selected', i === active ? 'true' : 'false');
        if (i === active) { inp.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
      });
    }
    function open() {
      var q = inp.value.trim().toUpperCase();
      var starts = [], has = [];
      syms.forEach(function (s) { var i = s.indexOf(q); if (!q || i === 0) { starts.push(s); } else if (i > 0) { has.push(s); } });
      hits = starts.concat(has);
      list.innerHTML = hits.length ? hits.map(function (s, i) {
        var r = rowOf[s] || {};
        return '<li role="option" id="fno-opt-' + i + '" data-pick="' + esc(s) + '"><span>' + mark(s, q) + '</span>' +
          (r.oi_regime ? '<span class="fno-tag ' + (r.oi_regime === 'UPTREND OI' ? 'up' : 'down') + '">' + esc(r.oi_regime) + '</span>' : '') + '</li>';
      }).join('') : '<li class="fno-pick-none" role="option" aria-disabled="true">No F&amp;O stock matches "' + esc(inp.value.trim()) + '"</li>';
      active = hits.length && q ? 0 : -1;
      list.hidden = false;
      inp.setAttribute('aria-expanded', 'true');
      paint();
    }
    function choose(sym) {
      if (!sym) { return; }
      inp.value = '';
      close();
      inp.blur();
      showStock(sym, false);
    }
    inp.addEventListener('input', open);
    inp.addEventListener('focus', open);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) { open(); }
        if (!hits.length) { return; }
        active = e.key === 'ArrowDown' ? Math.min(active + 1, hits.length - 1) : Math.max(active - 1, 0);
        paint();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        var q = inp.value.trim().toUpperCase();
        choose(active >= 0 ? hits[active] : (syms.indexOf(q) >= 0 ? q : hits[0]));
      } else if (e.key === 'Escape') {
        inp.value = '';
        close();
      }
    });
    list.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-pick]');
      e.preventDefault();
      if (li) { choose(li.getAttribute('data-pick')); }
    });
    inp.addEventListener('blur', function () { setTimeout(close, 120); });
  }

  function initDeepDive(rows) {
    var syms = rows.map(function (r) { return r.symbol; }).filter(Boolean).sort();
    if (!syms.length) { return; }
    var rowOf = {};
    rows.forEach(function (r) { rowOf[r.symbol] = r; });
    initPicker(syms, rowOf);
    $('fno-back').addEventListener('click', function () { switchTab('desk'); });
    $('fno-mon-b').addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-exp]');
      if (tr) { renderDaily(tr.getAttribute('data-exp')); }
    });
    $('fno-exp').addEventListener('change', function () { renderDaily(this.value); });
    window.__FNO_SELECT__ = function (sym) { showStock(sym, true); };
    var want = (/[?&]sym=([^&#]+)/.exec(location.search) || [])[1];
    want = want ? decodeURIComponent(want).toUpperCase() : null;
    if (want && syms.indexOf(want) >= 0) {
      showStock(want, true);
    }
  }
  document.addEventListener('fno:rows', function (e) { initDeepDive(e.detail || []); });

  /* ═══════════════════ SHARED: symbol clicks ═══════════════════ */
  function select(sym, ev) {
    if (ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) { return; }
    if (typeof window.__FNO_SELECT__ === 'function') {
      if (ev) { ev.preventDefault(); }
      window.__FNO_SELECT__(sym);
      return;
    }
    if (ev && ev.target && ev.target.closest && ev.target.closest('a')) { return; }
    location.search = '?sym=' + encodeURIComponent(sym);
  }
  function wireClicks() {
    document.querySelector('.fno-page').addEventListener('click', function (e) {
      var t = e.target.closest('[data-sym]');
      if (!t || e.target.closest('thead')) { return; }
      select(t.getAttribute('data-sym'), e);
    });
  }

  /* ═══════════════════ BOOT ═══════════════════ */
  function failed(msg) {
    var e = $('fno-scan-b');
    if (e) { e.innerHTML = '<tr><td>' + esc(msg) + '</td></tr>'; }
  }

  wireTabBar();
  wireTab3();
  wireClicks();
  fetch(UP + 'data/screens_fno.json').then(function (r) {
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.json();
  }).then(function (d) {
    if (!d) { failed('F&O data is not available for this session.'); return; }
    if (d.fut_scan || d.opt_scan) { renderDesk(d); }
    if ((d.rows || []).length) { renderAllTab(d); }
    if (!(d.rows || []).length && !d.fut_scan) { failed('F&O data is not available for this session.'); }
  }).catch(function () { failed('F&O data could not load. Please try again.'); });
}());
