/* /screens/fno/ — F&O OI & flow scanner (build_deploy/DESIGN.md "F&O on the public site").
 *
 * Section 1 (this file, step 3): hero counts, the two positional OI regime card lists, the sortable
 * scanner, the current-expiry CE/PE + delivery table. Reads `data/screens_fno.json`, written by
 * screens_pages.write_payloads() from unified_intel/fno_public.scanner_payload() -- a whitelist, so
 * nothing here can show a field the producer did not mean to publish.
 *
 * Section 2 (step 4, below): the per-stock deep-dive. It defines window.__FNO_SELECT__(sym) and reads
 * data/fno/<SYM>.json (fno_public.stock_payload). If it never initialises, a row click falls back
 * to the row's plain ?sym= link.
 *
 * Pinned file of the `screens` unit (shell_release.RENDERERS): it reaches public/ only with a release.
 */
(function () {
  'use strict';
  var CFG = window.__FNO__ || {}, UP = CFG.up || '../../';
  var MINUS = '−';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }
  function fmt(v, dp) {
    if (!isNum(v)) { return '—'; }
    v = Number(v);
    var s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return (v < 0 ? MINUS : '') + s;
  }
  function signed(v, dp, suffix) {
    if (!isNum(v)) { return '—'; }
    v = Number(v);
    var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + fmt(v, dp) + (suffix || '') + '</span>';
  }
  function day(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1]) : '—';
  }
  function dayShort(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + ' ' + MON[Number(m[2]) - 1]) : '';
  }
  function regimeTag(r) {
    if (r.oi_regime === 'UPTREND OI') { return '<span class="fno-tag up">UPTREND OI</span>'; }
    if (r.oi_regime === 'DOWNTREND OI') { return '<span class="fno-tag down">DOWNTREND OI</span>'; }
    return '<span class="fno-day">' + esc(r.day_regime || '—') + '</span>';
  }
  function flagTags(flags) {
    return (flags || []).length ? flags.map(function (f) { return '<span class="fno-tag flag">' + esc(f) + '</span>'; }).join('')
                                : '—';
  }

  var ROWS = [], state = { f: 'all', q: '', sort: null, dir: -1 };

  /* [key, label, kind]. kind: txt | sym | reg | n1 | n2 | pct | sgn1 */
  var SCOLS = [
    ['symbol', 'Symbol', 'sym'], ['spot', 'Spot', 'n1'], ['ret_20d', '20D %', 'pct'],
    ['vs_50dma', 'vs 50D %', 'pct'], ['vs_200dma', 'vs 200D %', 'pct'], ['oi_regime', 'OI regime', 'reg'],
    ['cycles_held', 'Cycles', 'n0'], ['oi_retained_pct', 'OI ret %', 'n1'], ['fut_oi_rank', 'FUT OI rank', 'n1'],
    ['cli_mwpl', 'Cli MWPL %', 'n1'], ['cli_rank', 'Cli rank', 'n1'], ['pcr_oi', 'PCR', 'n2'],
    ['deliv_20d', 'Deliv 20D %', 'n1'], ['net_opt_cr', 'Mo net opt (Cr)', 'sgn1'],
    ['del_val_month_cr', 'Mo del val (Cr)', 'sgn1']
  ];
  var ACOLS = [
    ['symbol', 'Symbol', 'sym'], ['spot', 'Spot', 'n1'], ['oi_regime', 'OI regime', 'reg'],
    ['ce_month_cr', 'CE month (Cr)', 'n1'], ['pe_month_cr', 'PE month (Cr)', 'n1'],
    ['net_opt_cr', 'Net opt PE−CE (Cr)', 'sgn1'], ['del_val_month_cr', 'Del val (Cr)', 'sgn1'],
    ['flags', 'Activity flags', 'flags']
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
    if (k === 'n0') { return '<td class="num">' + (isNum(v) && Number(v) > 0 ? fmt(v, 0) : '—') + '</td>'; }
    return '<td class="num">' + fmt(v, 1) + '</td>';
  }
  function head(id, cols, sortable) {
    $(id).innerHTML = cols.map(function (c) {
      var arr = sortable && state.sort === c[0] ? '<span class="fno-arr">' + (state.dir < 0 ? '▼' : '▲') + '</span>' : '';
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
  function renderAnomalies() {
    var min = Number(($('fno-min') || {}).value || 0);
    var out = ROWS.filter(function (r) { return isNum(r.net_opt_cr) && Math.abs(Number(r.net_opt_cr)) >= min; })
      .sort(function (a, b) { return Math.abs(Number(b.net_opt_cr)) - Math.abs(Number(a.net_opt_cr)); });
    head('fno-anom-h', ACOLS, false);
    $('fno-anom-count').textContent = out.length + ' of ' + ROWS.length + ' stocks';
    $('fno-anom-b').innerHTML = out.length ? out.map(function (r) { return rowHtml(ACOLS, r); }).join('')
      : '<tr><td colspan="' + ACOLS.length + '">No stock has net option flow this large this expiry.</td></tr>';
  }
  function regimeCards(id, nId, rows, tagCls, tagTxt) {
    var box = $(id);
    $(nId).textContent = rows.length ? rows.length + (rows.length === 1 ? ' stock' : ' stocks') : '';
    if (!rows.length) { box.innerHTML = '<p class="fno-empty">No stock is in this regime today.</p>'; return; }
    box.innerHTML = rows.map(function (r) {
      var exp = (r.oi_expansion || []).map(dayShort).filter(Boolean);
      return '<button type="button" class="fno-rc" data-sym="' + esc(r.symbol) + '">' +
        '<div class="fno-rc-top"><b>' + esc(r.symbol) + '</b><span class="fno-tag ' + tagCls + '">' + tagTxt + '</span></div>' +
        '<div><span class="fno-rc-k">Start</span> ' + esc(day(r.entry_date)) +
        (isNum(r.entry_px) ? ' <span class="fno-rc-k">(Ref ₹' + fmt(r.entry_px, 1) + ')</span>' : '') + '</div>' +
        '<div><span class="fno-rc-k">' + (r.oi_regime === 'DOWNTREND OI' ? 'Price chg since start' : 'Chg since start') +
        '</span> ' + signed(r.hold_ret_pct, 1, '%') + '</div>' +
        '<div><span class="fno-rc-k">OI expansion:</span> ' + (exp.length ? esc(exp.join(', ')) : '—') + '</div>' +
        '</button>';
    }).join('');
  }

  /* One select path for cards and rows. Section 2 defines __FNO_SELECT__; without it (script error,
     no chart library) the plain ?sym= link navigates. Ctrl/Cmd/Shift-click keeps the browser's own
     open-in-new-tab behaviour. */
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
  function wire() {
    $('fno-f').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) { return; }
      [].forEach.call(this.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      state.f = b.getAttribute('data-f');
      renderScanner();
    });
    $('fno-q').addEventListener('input', function () { state.q = this.value || ''; renderScanner(); });
    $('fno-min').addEventListener('change', renderAnomalies);
    $('fno-scan-h').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-k]');
      if (!th) { return; }
      var k = th.getAttribute('data-k');
      if (state.sort === k) { state.dir = -state.dir; } else { state.sort = k; state.dir = (k === 'symbol' || k === 'oi_regime') ? 1 : -1; }
      renderScanner();
    });
    document.querySelector('.fno-page').addEventListener('click', function (e) {
      var t = e.target.closest('[data-sym]');
      if (!t || e.target.closest('thead')) { return; }
      select(t.getAttribute('data-sym'), e);
    });
  }

  function render(data) {
    ROWS = (data && data.rows) || [];
    var up = ROWS.filter(function (r) { return r.oi_regime === 'UPTREND OI'; });
    var down = ROWS.filter(function (r) { return r.oi_regime === 'DOWNTREND OI'; });
    $('fno-asof').textContent = data && data.as_of ? 'as of ' + day(data.as_of) : '';
    $('fno-n-up').textContent = String(up.length);
    $('fno-n-down').textContent = String(down.length);
    $('fno-n-extra').textContent = String(ROWS.filter(function (r) { return r.is_extraordinary; }).length);
    $('fno-n-all').textContent = String(ROWS.length);
    regimeCards('fno-up', 'fno-up-n', up, 'up', 'UPTREND OI');
    regimeCards('fno-down', 'fno-down-n', down, 'down', 'DOWNTREND OI');
    renderScanner();
    renderAnomalies();
    window.__FNO_ROWS__ = ROWS;   /* Section 2 reads the selector list from here */
    document.dispatchEvent(new CustomEvent('fno:rows', { detail: ROWS }));
  }
  function failed(msg) {
    ['fno-scan-b', 'fno-anom-b'].forEach(function (id) {
      var e = $(id); if (e) { e.innerHTML = '<tr><td>' + esc(msg) + '</td></tr>'; }
    });
  }

  /* ───────────── Section 2: per-stock deep-dive (step 4) ─────────────
     Reads data/fno/<SYM>.json (fno_public.stock_payload, a whitelist) on select. Charts are
     TradingView Lightweight Charts 4.2.1, self-hosted at vendor/; every series colour is read from
     the page's own CSS tokens, never from the data. */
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
  /* Heavy-ΔOI marker codes from the producer (fno_public.MARKER_REGIME). */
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
    return code ? '<span class="fno-tag ' + code.toLowerCase() + '">' + MARK[code].t + '</span>' : '—';
  }

  var MCOLS = [
    ['exp', 'Expiry', 'exp'], ['foi_m', 'FUT OI (M)', 'n2'], ['cli', 'Cli MWPL %', 'n1'],
    ['mm_oi_chg', 'M-M OI %', 'pct'], ['ret', 'Ret %', 'pct'], ['vwap', 'VWAP', 'n1'],
    ['ce_itm_atm', 'CE ITM/ATM (Cr)', 'sgn1'], ['ce_otm', 'CE OTM (Cr)', 'sgn1'],
    ['pe_itm_atm', 'PE ITM/ATM (Cr)', 'sgn1'], ['pe_otm', 'PE OTM (Cr)', 'sgn1'],
    ['net_opt', 'Net opt PE−CE (Cr)', 'sgn1'], ['del_val', 'Del val (Cr)', 'sgn1'],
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
      /* a vertical swipe on a phone scrolls the page, not the chart */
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
  /* Crosshair `time` for date-string data may come back as the string or as a BusinessDay object. */
  function tkey(t) {
    if (typeof t === 'string') { return t; }
    if (t && t.year) { return t.year + '-' + ('0' + t.month).slice(-2) + '-' + ('0' + t.day).slice(-2); }
    if (typeof t === 'number') { return new Date(t * 1000).toISOString().slice(0, 10); }
    return null;
  }
  function unit(v, dp, suf) { return isNum(v) ? fmt(v, dp) + suf : '—'; }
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

    /* left scale hidden: its ticks would span the whole pane while FUT OI sits in the bottom band;
       the legend carries the value */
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
        sw(P.spot) + 'Spot <b>₹' + fmt(c.spot[i], 1) + '</b>' +
        sw(P.d50, 1) + '50D ₹' + fmt(c.dma50[i], 1) + sw(P.d200, 1) + '200D ₹' + fmt(c.dma200[i], 1) +
        sw(P.foi) + 'FUT OI <b>' + unit(c.fut_oi_m[i], 2, 'M') + '</b>' + sw(P.cli, 1) + 'Cli MWPL <b>' + unit(c.cli_mwpl[i], 1, '%') + '</b>' +
        (m ? ' · <b>' + MARK[m.regime].t + '</b> ΔOI ' + signed(m.doi_m, 2, 'M') + ' (' + signed(m.pct_oi, 1, '%') + ')' : '');
      $('fno-lg-flow').innerHTML = '<b>' + esc(day(t)) + '</b>' +
        (c.exp && c.exp[i] ? ' <span>(expiry ' + esc(day(c.exp[i])) + ')</span>' : '') +
        sw(alpha(P.good, 0.55)) + 'Delivery this expiry <b>₹' + fmt(cum.del[i], 0) + ' Cr</b> (day ₹' + fmt(c.del_val_cr[i], 0) + ' Cr)' +
        sw(P.flow) + 'Net option flow PE−CE <b>₹' + fmt(cum.opt[i], 0) + ' Cr</b>';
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
    var arrow = { arrowUp: '▲', arrowDown: '▼', circle: '●', square: '■' };
    $('fno-key-px').innerHTML = Object.keys(MARK).filter(function (k) { return used[k]; }).map(function (k) {
      return '<span style="color:' + P[MARK[k].c] + '">' + arrow[MARK[k].shape] + '</span> ' + MARK[k].t;
    }).join(' &nbsp; ') + (Object.keys(used).length ? ' &nbsp;·&nbsp; ' : '') +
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
    $('fno-dd-spot').textContent = isNum(s.spot) ? '₹' + fmt(s.spot, 1) : '—';
    $('fno-dd-reg').innerHTML = regimeTag(s);
    $('fno-dd-cli').textContent = isNum(s.cli_mwpl) ? fmt(s.cli_mwpl, 1) + '%' + (isNum(s.cli_rank) ? ' (' + fmt(s.cli_rank, 0) + ')' : '') : '—';
    $('fno-dd-foi').textContent = isNum(s.fut_oi_rank) ? fmt(s.fut_oi_rank, 0) : '—';
    $('fno-dd-pcr').textContent = fmt(s.pcr_oi, 2);
    var exp = (s.oi_expansion || []).map(dayShort).filter(Boolean);
    $('fno-dd-note').innerHTML = s.oi_regime
      ? 'In the ' + esc(s.oi_regime) + ' regime since <b>' + esc(day(s.entry_date)) + '</b>' +
        (isNum(s.entry_px) ? ' (ref ₹' + fmt(s.entry_px, 1) + ')' : '') +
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
    if (scroll) { $('fno-dd').hidden = false; $('fno-dd').scrollIntoView({ behavior: smooth(), block: 'start' }); }
    return loadStock(sym).then(function (d) {
      if (my !== DD.req) { return; }   /* a later pick won */
      renderStock(d);
    }).catch(function () {
      if (my !== DD.req) { return; }
      DD.data = null;
      dropCharts();
      $('fno-dd-sym').textContent = sym;
      $('fno-dd-note').textContent = 'History for ' + sym + ' could not load. Please try again.';
      $('fno-dd').hidden = false;
    });
  }
  function smooth() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
  function backToTop() { window.scrollTo({ top: 0, behavior: smooth() }); }

  /* Stock search: a combobox that narrows the F&O list as you type (owner 2026-12-08). Symbols that
     START with the query rank first, then those that contain it. Items carry data-pick, never
     data-sym: the page-wide click handler would treat data-sym as a scanner row (select + scroll). */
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
      hits = starts.concat(has);   /* ~200 names: the whole list scrolls, no cap */
      list.innerHTML = hits.length ? hits.map(function (s, i) {
        var r = rowOf[s] || {};
        return '<li role="option" id="fno-opt-' + i + '" data-pick="' + esc(s) + '"><span>' + mark(s, q) + '</span>' +
          (r.oi_regime ? '<span class="fno-tag ' + (r.oi_regime === 'UPTREND OI' ? 'up' : 'down') + '">' + esc(r.oi_regime) + '</span>' : '') + '</li>';
      }).join('') : '<li class="fno-pick-none" role="option" aria-disabled="true">No F&amp;O stock matches “' + esc(inp.value.trim()) + '”</li>';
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
    /* mousedown, not click: it lands before the input's blur closes the list */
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
    $('fno-back').addEventListener('click', backToTop);
    $('fno-float').addEventListener('click', backToTop);
    $('fno-mon-b').addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-exp]');
      if (tr) { renderDaily(tr.getAttribute('data-exp')); }
    });
    $('fno-exp').addEventListener('change', function () { renderDaily(this.value); });
    var dd = $('fno-dd'), fl = $('fno-float'), ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) { return; }
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        fl.hidden = dd.hidden || dd.getBoundingClientRect().top > window.innerHeight * 0.5;
      });
    }, { passive: true });
    window.__FNO_SELECT__ = function (sym) { showStock(sym, true); };
    var want = (/[?&]sym=([^&#]+)/.exec(location.search) || [])[1];
    want = want ? decodeURIComponent(want).toUpperCase() : null;
    if (want && syms.indexOf(want) >= 0) {
      showStock(want, true);
    } else {
      /* no pick yet: the deep-dive opens on the scanner's top row (largest |net option flow|), no scroll */
      var first = rows[0].symbol, my = ++DD.req;
      DD.sym = first;
      loadStock(first).then(function (d) { if (my === DD.req) { renderStock(d); } }).catch(function () { /* section stays hidden */ });
    }
  }
  document.addEventListener('fno:rows', function (e) { initDeepDive(e.detail || []); });

  wire();
  fetch(UP + 'data/screens_fno.json').then(function (r) {
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.json();
  }).then(function (d) {
    if (!d || !(d.rows || []).length) { failed('F&O data is not available for this session.'); return; }
    render(d);
  }).catch(function () { failed('F&O data could not load. Please try again.'); });
}());
