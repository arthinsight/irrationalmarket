(function () {
  var MINUS = '−';
  function pct(value) { return value == null ? '—' : (Number(value) * 100).toFixed(1) + '%'; }
  function label(value) { return value == null ? '—' : String(value); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  /* Trend strength prints as a WORD plus a signed number in the template's own vocabulary
     (Strong +3 / Positive +1 / Weak -1). Deriving both from one score keeps the label and the
     number from ever disagreeing, which a hand-written sample row cannot guarantee. */
  function strengthWord(v) {
    v = Number(v);
    if (!isFinite(v)) return '—';
    if (v >= 3) return 'Strong';
    if (v >= 2) return 'Firm';          /* 2026-12-23: a +3 trend that is not a Stage-2 leader (second layer) */
    if (v >= 1) return 'Positive';
    if (v <= -1) return 'Weak';
    return 'Flat';
  }
  function signed(v) {
    v = Number(v);
    if (!isFinite(v)) return '';
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v);
  }
  function strength(v) { return strengthWord(v) + ' ' + signed(v); }
  function toneOf(v) { v = Number(v); return v >= 1 ? 'good' : v <= -1 ? 'bad' : 'warn'; }
  function badgeOf(trend) { return trend === 'Bull' ? 'good' : trend === 'Bear' ? 'bad' : 'warn'; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function shortDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) { return label(iso); }
    return m[3] + ' ' + MON[Number(m[2]) - 1];
  }
  /* Public date format (owner rule): DD-MM-YYYY. Accepts 'YYYY-MM-DD' with or without a time part; anything else
     is NOT echoed (an unparsed string is how an ISO or a sample date reaches a reader), it returns ''. */
  function ddmmyyyy(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  /* Map a -3..+3 trend score onto the bar width the template uses for its samples (18%..100%),
     so a weak sector reads as a short bar instead of inheriting a hardcoded width. */
  function barWidth(v) {
    v = Math.max(-3, Math.min(3, Number(v) || 0));
    return Math.round(18 + ((v + 3) / 6) * 82) + '%';
  }

  /* Sector popup */
  var namesPromise = null;
  function companyNames() {
    if (!namesPromise) {
      namesPromise = fetch('../data/company_explorer.json').then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (d) {
          var out = {};
          Object.keys(d || {}).forEach(function (k) {
            (Array.isArray(d[k]) ? d[k] : []).forEach(function (x) { if (x && x.symbol && x.name) out[x.symbol] = x.name; });
          });
          return out;
        }).catch(function () { return {}; });
    }
    return namesPromise;
  }
  function titleCase(n) {
    return String(n || '').toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); })
      .replace(/\b(Ltd|Limited)\.?$/i, function (m) { return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase(); });
  }
  function closeSectorPopup() {
    var el = document.getElementById('sector-pop');
    if (el) { el.parentNode.removeChild(el); }
    document.removeEventListener('keydown', popKey);
    if (closeSectorPopup.back && closeSectorPopup.back.focus) { closeSectorPopup.back.focus(); }
  }
  function popKey(e) { if (e.key === 'Escape') { closeSectorPopup(); } }
  function openSectorPopup(sector, rows, from, total) {
    closeSectorPopup();
    closeSectorPopup.back = from || null;
    var wrap = document.createElement('div');
    wrap.id = 'sector-pop';
    wrap.setAttribute('style', 'position:fixed;inset:0;z-index:1000;background:rgba(15,23,42,.45);display:flex;' +
      'align-items:center;justify-content:center;padding:16px');
    wrap.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sector-pop-h" style="background:#fff;' +
      'color:inherit;border-radius:var(--r-md,12px);box-shadow:var(--sh-2,0 10px 30px rgba(0,0,0,.2));width:min(680px,100%);' +
      'max-height:80vh;display:flex;flex-direction:column">' +
      '<div style="display:flex;align-items:flex-start;gap:12px;padding:16px 18px;border-bottom:1px solid var(--line,#e5e7eb)">' +
      '<div style="flex:1"><h3 id="sector-pop-h" style="margin:0;font-size:var(--fs-lg,18px)">' + esc(sector) + '</h3>' +
      '<p style="margin:4px 0 0;color:var(--mut,#64748b);font-size:var(--fs-sm,13px)">' + rows.length +
      ' of ' + (total || rows.length) + ' Stage-2 stocks shown, longest in Stage 2 first. ' +
      'Return is from the close on the day the stock entered Stage 2. ' +
      'Stage is a description of the price trend, not a recommendation.</p></div>' +
      '<button type="button" aria-label="Close" data-close="1" style="border:0;background:none;font-size:22px;line-height:1;' +
      'cursor:pointer;color:var(--mut,#64748b);padding:2px 6px">×</button></div>' +
      '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:var(--fs-sm,13px)">' +
      '<thead><tr id="sector-pop-head"></tr></thead><tbody id="sector-pop-list"></tbody></table></div></div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      var th = e.target && e.target.closest ? e.target.closest('[data-sort]') : null;
      if (th) { var k = th.getAttribute('data-sort'); sortDir = sortKey === k ? -sortDir : (k === 's' ? 1 : (k === 'd' ? 1 : -1)); sortKey = k; draw(lastNames); return; }
      if (e.target === wrap || (e.target.getAttribute && e.target.getAttribute('data-close'))) { closeSectorPopup(); }
    });
    document.addEventListener('keydown', popKey);
    var btn = wrap.querySelector('[data-close]');
    if (btn) { btn.focus(); }
    var sortKey = 'd', sortDir = 1, lastNames = {};
    function dateKey(r) { return r.d || ('0' + (r.b || '')); }
    function val(r, k) { return k === 'd' ? dateKey(r) : k === 'mc' ? r.mc : k === 'r' ? r.r : r.s; }
    function fmtDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? m[3] + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1].slice(2) : '—'; }
    function draw(names) {
      lastNames = names || {};
      var head = document.getElementById('sector-pop-head'), body = document.getElementById('sector-pop-list');
      if (!head || !body) { return; }
      var narrow = (window.innerWidth || 1024) < 560, pad = narrow ? '6px 5px' : '8px 12px';
      var cols = [['s', 'Stock', 'left'], ['mc', narrow ? 'Mcap cr' : 'Mcap', 'right'], ['d', 'Stage 2 since', 'right'], ['r', 'Return', 'right']];
      head.innerHTML = cols.map(function (c) {
        var on = sortKey === c[0];
        return '<th scope="col" style="position:sticky;top:0;background:#fff;text-align:' + c[2] + ';padding:' + pad + ';' +
          'border-bottom:1px solid var(--line,#e5e7eb);font-weight:600;white-space:' + (narrow ? 'normal' : 'nowrap') + '">' +
          '<button type="button" data-sort="' + c[0] + '" style="border:0;background:none;font:inherit;cursor:pointer;' +
          'color:inherit;padding:0" aria-sort="' + (on ? (sortDir > 0 ? 'ascending' : 'descending') : 'none') + '">' +
          c[1] + (on ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
      }).join('');
      var list = rows.slice().sort(function (a, b) {
        var x = val(a, sortKey), y = val(b, sortKey);
        if (x == null && y == null) { return 0; } if (x == null) { return 1; } if (y == null) { return -1; }
        return (x < y ? -1 : x > y ? 1 : 0) * sortDir || String(a.s).localeCompare(String(b.s));
      });
      body.innerHTML = list.map(function (r) {
        var nm = (!narrow && lastNames[r.s]) ? titleCase(lastNames[r.s]) : '';
        var mc = r.mc == null ? '—' : (narrow ? '' : '₹') + Number(r.mc).toLocaleString('en-IN') + (narrow ? '' : ' cr');
        var since = r.d ? fmtDate(r.d) : (r.b ? 'before ' + fmtDate(r.b) : '—');
        var ret = r.r == null ? '—' : (r.r > 0 ? '+' : r.r < 0 ? MINUS : '') + Math.abs(r.r).toFixed(1) + '%';
        var tone = r.r == null ? 'var(--mut,#64748b)' : r.r >= 0 ? 'var(--good,#15803d)' : 'var(--bad,#b91c1c)';
        var td = 'padding:' + pad + ';border-bottom:1px solid var(--line,#f1f5f9);';
        return '<tr><td style="' + td + '"><a href="../company/?sym=' + encodeURIComponent(r.s) +
          '" style="text-decoration:none;color:inherit"><b>' + esc(r.s) + '</b>' +
          (nm ? ' <span style="color:var(--mut,#64748b)">' + esc(nm) + '</span>' : '') + '</a></td>' +
          '<td style="' + td + 'text-align:right;white-space:nowrap;color:var(--mut,#64748b)">' + mc + '</td>' +
          '<td style="' + td + 'text-align:right;white-space:' + (narrow ? 'normal' : 'nowrap') + '">' + since + '</td>' +
          '<td style="' + td + 'text-align:right;white-space:nowrap;font-weight:600;color:' + tone + '">' + ret + '</td></tr>';
      }).join('');
    }
    draw({});
    companyNames().then(draw);
  }
  function bindSectorPopup(list, members) {
    if (list.getAttribute('data-pop-bound')) { return; }
    list.setAttribute('data-pop-bound', '1');
    function hit(e) {
      var el = e.target && e.target.closest ? e.target.closest('.sector-open') : null;
      if (!el) { return; }
      var sec = el.getAttribute('data-sector');
      if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') { return; } e.preventDefault(); }
      openSectorPopup(sec, list.__members[sec] || [], el, Number(el.getAttribute('data-n')) || 0);
    }
    list.addEventListener('click', hit);
    list.addEventListener('keydown', hit);
    list.__members = members;
  }

  /* ---------------- F&O index direction (2026-12-08) ----------------
     Renders `data.fno_direction` (build_deploy/fno_public.py) into #fno-index-direction. The
     section stays hidden when the payload is null; the chart is skipped (tables still render) when
     the self-hosted library failed to load. Colours come from the page's CSS variables, never
     literals, so the section follows the site palette. */
  var FNO_SCOPE = { ALL_NSE_6: 'All NSE indices' };
  function cssVar(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }
  function sgn(v) {
    if (!isNum(v)) { return '—'; }      /* Number(null) is 0: test before converting */
    v = Number(v);
    var s = Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString('en-IN')
                                : (Math.round(Math.abs(v) * 10) / 10).toLocaleString('en-IN');
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + s;
  }
  function isNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }
  /* goodWhenNegative: on call tables covering (negative) is the supportive reading. */
  function toneClass(v, goodWhenNegative) {
    if (!isNum(v) || Number(v) === 0) { return ''; }
    var good = goodWhenNegative ? Number(v) < 0 : Number(v) > 0;
    return good ? 'up' : 'down';
  }
  function pivotTable(id, piv, goodWhenNegative) {
    var t = document.getElementById(id);
    if (!t) { return; }
    var bins = (piv && piv.bins) || [], rows = (piv && piv.rows) || [];
    t.querySelector('thead').innerHTML = '<tr><th>Expiry</th>' + bins.map(function (b) {
      return '<th>DTE ' + esc(b) + '</th>'; }).join('') + '</tr>';
    t.querySelector('tbody').innerHTML = rows.length ? rows.map(function (r) {
      return '<tr><td>' + esc(r.ym) + '</td>' + bins.map(function (b) {
        var v = (r.cells || {})[String(b)];
        if (!isNum(v)) { return '<td class="nil">—</td>'; }
        var tone = toneClass(v, goodWhenNegative);
        return '<td class="' + (tone === 'up' ? 'pos' : tone === 'down' ? 'neg' : '') + '">' + sgn(v) + '</td>';
      }).join('') + '</tr>';
    }).join('') : '<tr><td colspan="' + (bins.length + 1) + '" class="nil">No data</td></tr>';
  }
  var fnoChart = null;
  function fnoChartRender(nc) {
    var el = document.getElementById('fno-chart');
    var L = window.LightweightCharts;
    if (!el || !nc || !(nc.dates || []).length || !L) {
      if (el) { el.hidden = true; }
      return;
    }
    if (fnoChart) { fnoChart.remove(); fnoChart = null; }
    var line = cssVar('--line', 'rgba(15,23,42,.08)'), mut = cssVar('--mut', '#475569');
    var good = cssVar('--good', '#059669'), hl = cssVar('--hl', '#2563eb');
    fnoChart = L.createChart(el, {
      autoSize: true,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: mut,
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
      grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { visible: true, borderColor: line },
      leftPriceScale: { visible: true, borderColor: line },
      timeScale: { borderColor: line },
      crosshair: { mode: 0 }
    });
    var net = nc.dates.map(function (_, i) {
      var pe = (nc.cum_pe || [])[i], ce = (nc.cum_ce || [])[i];
      return (isNum(pe) && isNum(ce)) ? Math.round((pe - ce) * 10) / 10 : null;
    });
    function series(vals) {
      var out = [];
      nc.dates.forEach(function (d, i) { if (isNum(vals[i])) { out.push({ time: d, value: Number(vals[i]) }); } });
      return out;
    }
    var sSpot = fnoChart.addLineSeries({ color: good, lineWidth: 2, priceScaleId: 'right',
                                         priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    var sNet = fnoChart.addLineSeries({ color: hl, lineWidth: 2, priceScaleId: 'left',
                                        priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sSpot.setData(series(nc.spot || []));
    sNet.setData(series(net));
    fnoChart.timeScale().fitContent();
    var legend = document.getElementById('fno-legend'), base = legend ? legend.innerHTML : '';
    fnoChart.subscribeCrosshairMove(function (p) {
      if (!legend) { return; }
      var i = p && p.time ? nc.dates.indexOf(p.time) : -1;
      if (i < 0) { legend.innerHTML = base; return; }
      legend.innerHTML = '<b>' + esc(shortDate(nc.dates[i])) + ' ' + esc(String(nc.dates[i]).slice(0, 4)) +
        '</b> · <span class="k-spot">NIFTY spot ' + (isNum(nc.spot[i]) ? Number(nc.spot[i]).toLocaleString('en-IN') : '—') +
        '</span> · <span class="k-flow">Net flow PE−CE ' + sgn(net[i]) + '</span>';
    });
  }
  function renderFno(fno) {
    var sec = document.getElementById('fno-index-direction');
    if (!sec) { return; }
    var s = fno && fno.index_summary;
    if (!s || !fno.index_pivots) { sec.hidden = true; return; }
    sec.hidden = false;
    function set(id, html) { var e = document.getElementById(id); if (e) { e.innerHTML = html; } }
    set('fno-asof', ddmmyyyy(s.as_of) ? 'as of ' + ddmmyyyy(s.as_of) : 'date not available');
    var bias = document.getElementById('fno-bias');
    if (bias) {
      var st = toneClass(s.nifty_cum_ce, true), sk = toneClass(s.stocks_cum_opt, false);
      bias.className = 'badge ' + (st === 'up' && sk !== 'down' ? 'good' : st === 'down' && sk === 'down' ? 'bad' : 'warn');
      bias.textContent = s.bias || '—';
    }
    /* The "FII index: <n> contracts" chip moved to #fno-flows (renderFlows, owner 2026-12-14). Its payload
       fields (fii_net_contracts / fii_judgement / fii_oi_pct) still ship for the pre-release page; not read. */
    function kpi(id, v, goodWhenNegative) {
      var e = document.getElementById(id);
      if (!e) { return; }
      e.textContent = sgn(v);
      e.className = 'kpi-value ' + toneClass(v, goodWhenNegative);
    }
    kpi('fno-k-ce', s.nifty_cum_ce, true);
    kpi('fno-k-pe', s.nifty_cum_pe, false);
    kpi('fno-k-stk', s.stocks_cum_opt, false);
    set('fno-k-nse', '<span class="' + toneClass(s.nse6_cum_ce, true) + '">' + sgn(s.nse6_cum_ce) +
      '</span> <span class="sep">/</span> <span class="' + toneClass(s.nse6_cum_pe, false) + '">' + sgn(s.nse6_cum_pe) + '</span>');
    var sel = document.getElementById('idx-pivot-select');
    var keys = Object.keys(fno.index_pivots).filter(function (k) {
      return ((fno.index_pivots[k] || {}).rows || []).length; });
    if (sel) {
      sel.innerHTML = keys.map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(FNO_SCOPE[k] || k) + '</option>'; }).join('');
      var draw = function () {
        var k = sel.value;
        pivotTable('fno-t-ce', fno.index_pivots[k], true);
        pivotTable('fno-t-pe', (fno.index_pe_pivots || {})[k], false);
        set('fno-pe-scope', esc(FNO_SCOPE[k] || k));
      };
      sel.onchange = draw;
      draw();
    }
    pivotTable('fno-t-stk', fno.stocks_cumsum_pivot, false);
    fnoChartRender(fno.nifty_cumsum_chart);
  }

  /* ---------------- Institutional flows (#fno-flows, 2026-12-14) ----------------
     Renders `data.fno_flows` (build_deploy/flows_public.py). Every state says what it has IN WORDS: no cash on file,
     1-4 cash sessions (cards only), 5+ (daily chart + the cumulative view), a missed session (named; any sum that
     would span it is withheld), a futures history too short for a percentile. Never a bare "—" chip.
     Colour: --good/--bad for the SIGN of a cash flow only; positions and percentiles are neutral (owner decision 3).
     ONE combined positioning chart (owner decision 5): the three series sit in separate stacked bands on hidden
     scales (a banded scale would print values across the whole pane, and a hidden scale's last-value label leaked
     "946.13K" onto the visible axis in the demo); the legend carries every value, latest by default. */
  var flChart = null, flCashChart = null;
  var FL_CASH_DAILY = 66;   /* sessions of daily cash bars (~3 months); the cumulative view covers the whole series */
  var FL_SEP = ' · ';
  /* cssVar fallbacks = the tokens' real values (big_picture.html :root), as the rest of this file does. */
  var FL_FALLBACK = { '--g700': '#334155', '--hl': '#2563eb', '--g500': '#64748b', '--warn': '#d97706' };
  function flDate(iso) { iso = String(iso || ''); return iso ? shortDate(iso) + ' ' + iso.slice(0, 4) : ''; }
  function flInr(v, dec) {
    return Math.abs(Number(v)).toLocaleString('en-IN', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function flSign(v) { v = Number(v); return v > 0 ? '+' : v < 0 ? MINUS : ''; }
  function flCr(v, dec) { return isNum(v) ? flSign(v) + '₹' + flInr(v, dec) + ' Cr' : ''; }
  function flCrPlain(v) { return isNum(v) ? '₹' + flInr(v, 0) + ' Cr' : ''; }
  function flCnt(v) { return isNum(v) ? flSign(v) + flInr(v, 0) : ''; }
  function flCrCompact(v) {
    if (!isNum(v)) { return ''; }
    var a = Math.abs(Number(v));
    return '₹' + (a >= 1e5 ? (a / 1e5).toFixed(2) + 'L Cr' : flInr(a, 0) + ' Cr');
  }
  function flOrdinal(n) {
    n = Math.round(Number(n));
    var t = n % 100, u = n % 10;
    return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
  }
  function flTone(v) { return !isNum(v) || Number(v) === 0 ? '' : Number(v) > 0 ? 'up' : 'down'; }
  function flDays(ds) {
    ds = ds || [];
    var head = ds.slice(-3).map(shortDate).join(', ');
    return ds.length > 3 ? head + ' and ' + (ds.length - 3) + ' earlier' : head;
  }
  function flKpi(label, valueHtml, valueTone, noteHtml) {
    return '<article class="kpi"><div class="kpi-label">' + label + '</div><div class="kpi-value' +
      (valueTone ? ' ' + valueTone : '') + '">' + valueHtml + '</div><div class="kpi-note">' + noteHtml + '</div></article>';
  }
  function flSumText(s, who) {
    if (isNum(s[who])) { return s.need + '-day <b>' + flCr(s[who], 0) + '</b>'; }
    if ((s.missed || []).length) {
      return s.need + '-day sum withheld: ' + s.have + ' of ' + s.need + ' sessions on file (missed ' + esc(flDays(s.missed)) + ')';
    }
    return s.need + '-day sum once ' + s.need + ' sessions are on file';
  }
  function flSumsNote(c, who) {
    var s5 = (c.sums || {})['5'] || {}, s20 = (c.sums || {})['20'] || {};
    var m5 = s5.missed || [], m20 = s20.missed || [];
    if (!isNum(s5[who]) && !isNum(s20[who]) && !m5.length && !m20.length) {
      return '5- and 20-day sums start once 5 and 20 sessions are on file (' + c.days_available + ' so far)';
    }
    if (m20.length) {      /* name the missed sessions ONCE (phones), then say which sums they withhold */
      var w = m5.length ? '5- and 20-day sums withheld' : flSumText(s5, who) + FL_SEP + '20-day sum withheld';
      return 'Missed: ' + esc(flDays(m20)) + FL_SEP + w;
    }
    return flSumText(s5, who) + FL_SEP + flSumText(s20, who);
  }
  function flCashKpi(c, who, name) {
    if (!c || !c.days_available) {
      return flKpi(name + ' cash, net', 'Not on file yet', '', 'Exchange provisional cash figures appear here from the first session on file.');
    }
    var note = flSumsNote(c, who);
    var newer = (c.missed || []).filter(function (d) { return d > c.date; });
    if (c.behind_sessions > 0 && note.indexOf('Missed: ') !== 0) {
      note = 'Newer session' + (newer.length > 1 ? 's' : '') + ' not on file: ' + esc(flDays(newer)) + FL_SEP + note;
    }
    /* Bought/sold live HERE, once: the cash panel's own cards repeated the net (owner 2026-12-14: "showing twice"). */
    if (isNum(c[who + '_buy_cr']) && isNum(c[who + '_sell_cr'])) {
      note = 'Bought ' + flCrPlain(c[who + '_buy_cr']) + FL_SEP + 'sold ' + flCrPlain(c[who + '_sell_cr']) + '<br>' + note;
    }
    return flKpi(name + ' cash, net' + FL_SEP + esc(shortDate(c.date)), flCr(c[who + '_net_cr'], 0), flTone(c[who + '_net_cr']), note);
  }
  function flBookKpi(b, label, win, tail) {
    if (!b) { return flKpi(label, 'Not on file', '', 'NSE participant open interest is not on file.'); }
    var note = 'Long share <b>' + Number(b.long_pct).toFixed(1) + '%</b>';
    if (b.extreme) {
      note += FL_SEP + '<span class="p-pill">' + esc(b.extreme) + ' ' + esc(win.label) + '</span>';
    } else if (isNum(b.long_pct_rank)) {
      note += FL_SEP + '<span class="p-pill">' + flOrdinal(b.long_pct_rank) + ' percentile</span> ' + esc(win.label);
    } else {
      note += FL_SEP + 'percentile from ' + win.min + ' sessions (' + win.n + ' so far)';
    }
    if (isNum(b.long_pct_avg)) { note += ' (average ' + Number(b.long_pct_avg).toFixed(1) + '%)'; }
    if (isNum(b.chg_1d)) { note += FL_SEP + '1-day ' + flCnt(b.chg_1d); }
    if (tail) { note += FL_SEP + tail; }
    return flKpi(label + FL_SEP + esc(shortDate(b.date)), flCnt(b.net), '', note);
  }
  function flPoints(dates, vals, colorOf) {
    return dates.map(function (d, i) {
      var v = vals[i];
      if (!isNum(v)) { return { time: d }; }                 /* whitespace: a missing day stays a visible gap */
      var p = { time: d, value: Number(v) };
      if (colorOf) { p.color = colorOf(Number(v)); }
      return p;
    });
  }
  function flChartOpts(L, showRight) {
    var line = cssVar('--line', 'rgba(15,23,42,.08)'), mut = cssVar('--mut', '#475569');
    return {
      autoSize: true,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: mut,
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
      grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { visible: !!showRight, borderColor: line },
      leftPriceScale: { visible: false },
      timeScale: { borderColor: line },
      crosshair: { mode: 0, horzLine: { visible: !!showRight, labelVisible: !!showRight } },
      handleScroll: { vertTouchDrag: false }
    };
  }
  function flLine(chart, color, scaleId, dashed) {
    return chart.addLineSeries({ color: color, lineWidth: 2, lineStyle: dashed ? 2 : 0, priceScaleId: scaleId,
      lastValueVisible: false, priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
  }
  function flCashChartRender(f) {
    var wrap = document.getElementById('fl-cash-wrap'), el = document.getElementById('fl-cash-chart');
    var legend = document.getElementById('fl-cash-legend'), credit = document.getElementById('fl-cash-credit');
    var L = window.LightweightCharts, S = f.series || {}, c = f.cash || {};
    if (flCashChart) { flCashChart.remove(); flCashChart = null; }
    var on = !!(L && el && c.days_available >= (c.chart_min || 5));
    [wrap, legend, credit].forEach(function (x) { if (x) { x.hidden = !on; } });
    if (!on) { return; }
    var from = (S.cash_fii || []).findIndex(function (v) { return isNum(v); });
    if (from >= 0) { from = Math.max(from, S.dates.length - FL_CASH_DAILY); }   /* daily bars: last 3 months */
    if (from < 0) { [wrap, legend, credit].forEach(function (x) { if (x) { x.hidden = true; } }); return; }
    var dates = S.dates.slice(from), fv = S.cash_fii.slice(from), dv = S.cash_dii.slice(from);
    var good = cssVar('--good', '#059669'), bad = cssVar('--bad', '#dc2626'), grey = cssVar('--g500', '#64748b');
    flCashChart = L.createChart(el, flChartOpts(L, true));
    var sF = flCashChart.addHistogramSeries({ priceScaleId: 'right', lastValueVisible: false, priceLineVisible: false,
      priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    var sD = flLine(flCashChart, grey, 'right', false);
    sF.setData(flPoints(dates, fv, function (v) { return v >= 0 ? good : bad; }));
    sD.setData(flPoints(dates, dv));
    flCashChart.timeScale().fitContent();
    function at(i) {
      return '<b>' + esc(flDate(dates[i])) + '</b>' + FL_SEP +
        (dates.length >= FL_CASH_DAILY ? 'last ' + FL_CASH_DAILY + ' sessions' + FL_SEP : '') +
        '<span class="li">FII/FPI (bars) ' + (isNum(fv[i]) ? '<span class="' + flTone(fv[i]) + '">' + flCr(fv[i], 0) + '</span>' : 'not on file') + '</span>' + FL_SEP +
        '<span class="li k-d"><i class="sw"></i>DII ' + (isNum(dv[i]) ? flCr(dv[i], 0) : 'not on file') + '</span>';
    }
    var last = dates.length - 1;
    while (last > 0 && !isNum(fv[last])) { last--; }     /* default = newest session ON FILE, not a missed one */
    legend.innerHTML = at(last);
    flCashChart.subscribeCrosshairMove(function (p) {
      var i = p && p.time ? dates.indexOf(p.time) : -1;
      legend.innerHTML = at(i < 0 ? last : i);
    });
  }
  var FL_BANDS = {
    fut: [['nifty', { top: 0.06, bottom: 0.70 }], ['idx', { top: 0.38, bottom: 0.38 }], ['stk', { top: 0.70, bottom: 0.04 }]],
    cash: [['nifty', { top: 0.06, bottom: 0.62 }], ['cash', { top: 0.46, bottom: 0.04 }]]
  };
  function flMainRender(f, mode, range) {
    var el = document.getElementById('fl-chart'), legend = document.getElementById('fl-legend');
    var L = window.LightweightCharts, S = f.series || {};
    if (flChart) { flChart.remove(); flChart = null; }
    if (!L || !el || !(S.dates || []).length) { return false; }
    /* Each view starts where ITS data starts: cash history (2014 on) is far longer than participant OI. */
    var start = Math.max(0, (S.fii_idx_net || []).findIndex(function (v) { return isNum(v); }));
    if (mode === 'cash') {
      start = (S.cash_fii_cum || []).findIndex(function (v) { return isNum(v); });
      if (start < 0) { mode = 'fut'; start = 0; }
    }
    var n = S.dates.length;
    if (range > 0) { start = Math.max(start, n - range); }
    var dates = S.dates.slice(start);
    var cols = mode === 'cash'
      ? [['nifty', 'NIFTY 50', 'k-n', '--g700', S.nifty, 'nifty', false, function (v) { return flInr(v, 2); }],
         ['fii', 'FII/FPI cash, cumulative', 'k-i', '--hl', S.cash_fii_cum, 'cash', false, function (v) { return flCr(v, 0); }],
         ['dii', 'DII cash, cumulative', 'k-d', '--g500', S.cash_dii_cum, 'cash', true, function (v) { return flCr(v, 0); }]]
      : [['nifty', 'NIFTY 50', 'k-n', '--g700', S.nifty, 'nifty', false, function (v) { return flInr(v, 2); }],
         ['idx', 'FII index futures, net', 'k-i', '--hl', S.fii_idx_net, 'idx', false, function (v) { return flCnt(v) + ' contracts'; }],
         ['stk', 'FII stock futures, net', 'k-s', '--warn', S.fii_stk_net, 'stk', false, function (v) { return flCnt(v) + ' contracts'; }]];
    flChart = L.createChart(el, flChartOpts(L, false));
    var vals = cols.map(function (c) { return (c[4] || []).slice(start); });
    cols.forEach(function (c, k) {
      var s = flLine(flChart, cssVar(c[3], FL_FALLBACK[c[3]]), c[5], c[6]);
      s.setData(flPoints(dates, vals[k]));
    });
    FL_BANDS[mode].forEach(function (b) { flChart.priceScale(b[0]).applyOptions({ scaleMargins: b[1] }); });
    flChart.timeScale().fitContent();
    var tags = mode === 'cash' ? ['NIFTY 50', 'FII and DII cash, cumulative ₹ Cr since ' + flDate(dates[0]), ''] :
                                 ['NIFTY 50', 'FII index futures, net', 'FII stock futures, net'];
    var tops = mode === 'cash' ? ['0', 'calc((100% - 28px) * .40)', ''] : ['0', 'calc((100% - 28px) * .33)', 'calc((100% - 28px) * .66)'];
    tags.forEach(function (t, k) {
      var e = document.getElementById('fl-band-' + (k + 1));
      if (e) { e.textContent = t; e.style.top = tops[k]; }
    });
    function at(i) {
      return '<b>' + esc(flDate(dates[i])) + '</b>' + cols.map(function (c, k) {
        var v = vals[k][i];
        return FL_SEP + '<span class="li ' + c[2] + '"><i class="sw"></i>' + c[1] + ' ' + (isNum(v) ? c[7](v) : 'not on file') + '</span>';
      }).join('');
    }
    var last = dates.length - 1;
    while (last > 0 && !isNum(vals[1][last])) { last--; }
    if (legend) { legend.innerHTML = at(last); }
    flChart.subscribeCrosshairMove(function (p) {
      if (!legend) { return; }
      var i = p && p.time ? dates.indexOf(p.time) : -1;
      legend.innerHTML = at(i < 0 ? last : i);
    });
    return true;
  }
  function renderFlows(f) {
    var sec = document.getElementById('fno-flows');
    if (!sec) { return; }
    if (!f || !f.idx || !f.series || !(f.series.dates || []).length) { sec.hidden = true; return; }
    sec.hidden = false;
    function set(id, html) { var e = document.getElementById(id); if (e) { e.innerHTML = html; } }
    var c = f.cash || { days_available: 0, sums: {}, missed: [] }, win = f.window || { label: '', n: 0, min: 0 };
    var minDays = c.chart_min || 5;
    set('fl-asof', ddmmyyyy(f.as_of) ? 'as of ' + ddmmyyyy(f.as_of) : 'date not available');

    var badges = [];
    var t = f.nifty_traded;
    if (t && isNum(t.net)) {
      badges.push('<span class="badge plain">NIFTY futures traded ' + esc(shortDate(t.date)) + ': FII bought ' +
        flInr(t.buy, 0) + ', sold ' + flInr(t.sell, 0) + ' contracts (net ' + flCnt(t.net) + ')</span>');
    }
    badges.push('<span class="badge plain">Positioning history: ' + flInr(win.n, 0) + ' sessions ' + esc(win.label) + '</span>');
    /* No 20-day cash badge: the 5/20-day sums are on the FII/DII cards (one place per number, owner 2026-12-14). */
    set('fl-badges', badges.join(''));

    var stkTail = f.stk && isNum(f.stk.oi_value_cr) ? 'open interest ' + flCrCompact(f.stk.oi_value_cr) : '';
    set('fl-kpis', [
      flCashKpi(c, 'fii', 'FII/FPI'),
      flCashKpi(c, 'dii', 'DII'),
      flBookKpi(f.idx, 'FII index futures, net', win, ''),
      flBookKpi(f.stk, 'FII stock futures, net', win, stkTail)
    ].join(''));

    /* Cash panel: cards from session 1; the daily chart from `chart_min` sessions. */
    var missed = c.missed || [];
    set('fl-cash-sub', c.days_available
      ? 'Exchange provisional figures, ₹ crore' + FL_SEP + flInr(c.days_available, 0) + (c.days_available === 1 ? ' session' : ' sessions') +
        ' on file since ' + esc(flDate(c.start_date)) + (missed.length ? FL_SEP + 'missed: ' + esc(flDays(missed)) : '')
      : 'Exchange provisional figures, ₹ crore' + FL_SEP + 'none on file yet');
    function card(who, name) {
      return '<div class="cash-card"><div class="cash-card-head">' + name + FL_SEP + esc(shortDate(c.date)) + '</div>' +
        '<div class="cash-card-val ' + flTone(c[who + '_net_cr']) + '">' + flCr(c[who + '_net_cr'], 2) + '</div>' +
        '<div class="cash-card-sub">Bought ' + flCrPlain(c[who + '_buy_cr']) + FL_SEP + 'sold ' + flCrPlain(c[who + '_sell_cr']) + '</div></div>';
    }
    void card;   // kept for reference; the per-day cash cards duplicated the headline KPIs (owner 2026-12-14)
    set('fl-cash-cards', '');
    var notes = [];
    if (c.days_available < minDays) {
      notes.push('A daily chart appears once ' + minDays + ' sessions are on file (' + c.days_available + ' so far).');
    }
    if (missed.length) {
      notes.push('A missing session is left as a gap, and no 5- or 20-day sum is shown across it.');
    }
    var cn = document.getElementById('fl-cash-note');
    if (cn) { cn.textContent = notes.join(' '); cn.hidden = !notes.length; }

    /* Positioning chart (+ the cumulative cash view once there are `chart_min` cash sessions). */
    var modeBox = document.getElementById('fl-mode'), rangeBox = document.getElementById('fl-range');
    var wrap = document.getElementById('fl-wrap'), note = document.getElementById('fl-chart-note');
    var state = { mode: 'fut', range: 0 };
    if (modeBox) { modeBox.hidden = c.days_available < minDays; }
    function press(box, attr, val) {
      if (!box) { return; }
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(val)));
      });
    }
    function draw() {
      var ok = false;
      try { ok = flMainRender(f, state.mode, state.range); } catch (e) { ok = false; }   /* a chart failure keeps the cards */
      if (wrap) { wrap.hidden = !ok; }
      if (rangeBox) { rangeBox.hidden = !ok; }
      if (modeBox && !ok) { modeBox.hidden = true; }
      if (note) {
        note.hidden = ok;
        note.textContent = ok ? '' : 'The chart library did not load; every figure above is current.';
      }
    }
    if (modeBox) {
      modeBox.onclick = function (e) {
        var b = e.target.closest('button[data-mode]');
        if (!b) { return; }
        state.mode = b.getAttribute('data-mode'); press(modeBox, 'data-mode', state.mode); draw();
      };
      press(modeBox, 'data-mode', state.mode);
    }
    if (rangeBox) {
      rangeBox.onclick = function (e) {
        var b = e.target.closest('button[data-range]');
        if (!b) { return; }
        state.range = Number(b.getAttribute('data-range')) || 0; press(rangeBox, 'data-range', state.range); draw();
      };
      press(rangeBox, 'data-range', state.range);
    }
    draw();
    try { flCashChartRender(f); } catch (e) {
      ['fl-cash-wrap', 'fl-cash-legend', 'fl-cash-credit'].forEach(function (id) { var x = document.getElementById(id); if (x) { x.hidden = true; } });
    }

    var parts = [
      'Cash flows are the exchanges’ provisional daily net purchases (bought minus sold) in the cash market by foreign ' +
        'portfolio investors (FII/FPI) and domestic institutions (DII), in ₹ crore. A session missing from the record ' +
        'is left as a gap, and a 5- or 20-day sum that would include one is not shown.',
      'Futures positioning is FIIs’ open index and stock futures contracts from NSE’s participant-wise open interest. ' +
        '<strong>Net</strong> is long minus short contracts; <strong>long share</strong> is long contracts as a share of long plus short. ' +
        'The percentile places today’s long share among the ' + win.n + ' sessions ' + esc(win.label) + '.'
    ].concat((f.notes || []).map(esc)).concat([
      'The chart stacks NIFTY 50 and the two futures books in separate bands, each on its own scale; the line above the chart gives the values.',
      'This describes positioning only. It is context, not a prediction or a trading call.'
    ]);
    set('fl-explain-body', parts.map(function (p) { return '<span>' + p + '</span>'; }).join(''));
  }

  /* ---------------- NIFTY option flow + active levels (2026-12-24, owner design) ----------------
     Renders `data.nifty_views` (build_deploy/fno_public.py nifty_views_payload) into #nifty-views: per monthly expiry,
     option flow against the same point of the 12 prior expiries, and the cycle range / floor / ceiling / broken levels
     / strike table. Dates print DD-MM-YYYY (DD-MM without the year). Null payload -> section hidden. */
  var renderNiftyViews = (function () {
  var NV = null, nvBound = false;
  const tip = document.getElementById("bpTip");
  const chainWrap = document.getElementById("bpChainWrap");
  const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const dmy = s => s ? `${s.slice(8,10)}-${s.slice(5,7)}-${s.slice(0,4)}` : "";
    const dm = s => s ? `${s.slice(8,10)}-${s.slice(5,7)}` : "";
    const dLabel = s => `${+s.slice(8,10)} ${MON[+s.slice(5,7)-1]} ${s.slice(0,4)}`;
    const fmtN = (v, s = false) => {
      if (v == null || !isFinite(v)) return "—";
      const out = Math.round(v).toLocaleString("en-IN");
      return s && v > 0 ? "+" + out : out;
    };
    const fmtCr = v => (v >= 0 ? "+" : "−") + "₹" + Math.abs(v).toFixed(1);
    // pills use the SAME 25th-75th band the tile prints as "Typical range" (fix: 79th pct read "Typical" above it)
    function bandStatusClass(type, pct) {
      if (pct == null) return "flat";
      return (pct > 75 || pct < 25) ? "warn" : "flat";
    }
    function bandStatusText(type, pct) {
      if (pct == null) return "—";
      if (type === "net") return pct > 75 ? "High put tilt" : pct < 25 ? "High call tilt" : "Typical";
      return pct > 75 ? "Above typical" : pct < 25 ? "Below typical" : "Typical";
    }
    function wallBadge(st) {
      const S = (st || "").toUpperCase();
      if (S === "BROKEN") return `<span class="bp-pill bear">BROKEN</span>`;
      if (S === "TESTED") return `<span class="bp-pill warn">TESTED</span>`;
      if (S === "CUTTING") return `<span class="bp-pill warn">CUTTING</span>`;
      return `<span class="bp-pill bull">HOLDING</span>`;
    }
    function showTip(ev, html) {
      tip.innerHTML = html;
      tip.style.display = "block";
      let x = ev.clientX + 14, y = ev.clientY + 14;
      const r = tip.getBoundingClientRect();
      if (x + r.width > window.innerWidth - 10) x = ev.clientX - r.width - 14;
      if (y + r.height > window.innerHeight - 10) y = ev.clientY - r.height - 14;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    }
    function hideTip() { tip.style.display = "none"; }
  
    function renderBandChart(elId, rows, field, bandField, opts) {
      const el = document.getElementById(elId);
      const W = opts.width, H = opts.height;
      const M = { top: 18, right: 16, bottom: 28, left: 48 };
      const pw = W - M.left - M.right, ph = H - M.top - M.bottom;
  
      const vals = [];
      rows.forEach(r => {
        vals.push(r[field]);
        const b = r[bandField];
        if (b) {
          vals.push(b.p25, b.p75, b.p90);
          if (opts.showP10) vals.push(b.p10);
        }
      });
      if (opts.includeZero) vals.push(0);
      let minV = Math.min(...vals), maxV = Math.max(...vals);
      const span = (maxV - minV) || 100;
      minV -= span * 0.08; maxV += span * 0.10;
  
      const n = rows.length;
      const xOf = i => M.left + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
      const yOf = v => M.top + ph - ((v - minV) / (maxV - minV)) * ph;
  
      let grid = "";
      for (let s = 0; s <= 4; s++) {
        const val = minV + ((maxV - minV) * s) / 4, y = yOf(val);
        grid += `<line x1="${M.left}" y1="${y.toFixed(1)}" x2="${W - M.right}" y2="${y.toFixed(1)}" stroke="#f1f5f9"/>`;
        grid += `<text x="${M.left - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${fmtN(val)}</text>`;
      }
      const zeroLine = (opts.includeZero && minV < 0 && maxV > 0)
        ? `<line x1="${M.left}" y1="${yOf(0).toFixed(1)}" x2="${W - M.right}" y2="${yOf(0).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.2"/>`
        : "";
  
      let xLabels = "";
      const idxs = new Set();
      const tc = Math.min(n, 7);
      for (let k = 0; k < tc; k++) idxs.add(Math.round((k / Math.max(1, tc - 1)) * (n - 1)));
      idxs.forEach(i => {
        xLabels += `<text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#64748b">D${rows[i].dte}</text>`;
      });
  
      let bandPoly = "";
      const topPts = [], botPts = [];
      rows.forEach((r, i) => {
        const b = r[bandField];
        if (!b) return;
        topPts.push(`${xOf(i).toFixed(1)},${yOf(b.p75).toFixed(1)}`);
        botPts.unshift(`${xOf(i).toFixed(1)},${yOf(b.p25).toFixed(1)}`);
      });
      if (topPts.length >= 2) {
        bandPoly = `<polygon points="${topPts.concat(botPts).join(" ")}" fill="rgba(148,163,184,0.22)"/>`;
      }
  
      const poly = (fn, stroke, w, dash = "") => {
        const pts = [];
        rows.forEach((r, i) => { const v = fn(r); if (v != null) pts.push(`${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`); });
        return pts.length < 2 ? "" : `<polyline points="${pts.join(" ")}" fill="none" stroke="${stroke}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
      };
  
      let shiftMark = "";
      if (opts.breakDate) {
        const bi = rows.findIndex(r => r.date === opts.breakDate);
        if (bi >= 0) {
          const bx = xOf(bi), by = yOf(rows[bi][field]);
          shiftMark = `
            <line x1="${bx.toFixed(1)}" y1="${M.top}" x2="${bx.toFixed(1)}" y2="${(H - M.bottom).toFixed(1)}" stroke="#d97706" stroke-width="1.4" stroke-dasharray="4,3"/>
            <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.5"/>
            <text x="${Math.min(W - M.right - 2, bx + 5).toFixed(1)}" y="${(M.top + 10).toFixed(1)}" font-size="9.5" font-weight="700" fill="#b45309" text-anchor="${bi > n * 0.7 ? 'end' : 'start'}">Range shift (${dm(rows[bi].date)})</text>`;
        }
      }
  
      const last = rows[n - 1];
      const colW = n > 1 ? pw / (n - 1) : pw;
      const hits = rows.map((_, i) => `<rect data-i="${i}" x="${Math.max(M.left, xOf(i) - colW / 2).toFixed(1)}" y="${M.top}" width="${colW.toFixed(1)}" height="${ph}" fill="transparent" style="cursor:crosshair"/>`).join("");
  
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
        ${grid}${zeroLine}${bandPoly}
        ${opts.showP10 ? poly(r => r[bandField]?.p10, "#94a3b8", 1.2, "4,4") : ""}
        ${poly(r => r[bandField]?.p90, "#94a3b8", 1.2, "4,4")}
        ${poly(r => r[bandField]?.p50, "#64748b", 1.1, "2,3")}
        ${shiftMark}
        ${poly(r => r[field], opts.color, 2.5)}
        <circle cx="${xOf(n - 1).toFixed(1)}" cy="${yOf(last[field]).toFixed(1)}" r="4" fill="${opts.color}" stroke="#fff" stroke-width="1.5"/>
        ${xLabels}
        <line x1="${M.left}" y1="${M.top}" x2="${M.left}" y2="${H - M.bottom}" stroke="#e2e8f0"/>
        <line x1="${M.left}" y1="${H - M.bottom}" x2="${W - M.right}" y2="${H - M.bottom}" stroke="#e2e8f0"/>
        <g class="bp-hits">${hits}</g>
      </svg>`;
  
      el.querySelectorAll(".bp-hits rect").forEach(rect => {
        const r = rows[Number(rect.getAttribute("data-i"))], b = r[bandField];
        rect.addEventListener("mousemove", ev => {
          showTip(ev, `
            <div class="bp-tip-hd"><span>${dmy(r.date)} (DTE ${r.dte})</span><span>${fmtN(r.spot)}</span></div>
            <div class="bp-tip-row"><span>${opts.label}</span><b>${fmtN(r[field], opts.signed)}</b></div>
            ${b ? `<div class="bp-tip-row"><span>Mid</span><span>${fmtN(b.p50, opts.signed)}</span></div>
                   <div class="bp-tip-row"><span>Typical range</span><span>${fmtN(b.p25, opts.signed)} to ${fmtN(b.p75, opts.signed)}</span></div>` : ""}
          `);
        });
        rect.addEventListener("mouseleave", hideTip);
      });
    }
  
  
    const STATE = { inside: ["bull", "Inside Cycle Range"], above: ["bull", "Above Cycle Range"],
                    below: ["bear", "Below Cycle Range"], outside: ["warn", "Outside Cycle Range"] };
    function nvRender(expKey) {
      const E = NV.expiries[expKey], f = E.flow, rows = f.rows, lat = rows[rows.length - 1], L = E.levels;
      document.getElementById("bpFlowSub").innerHTML = `As of <b>${dmy(lat.date)}</b> · ${lat.dte} days to expiry · ₹ Cr`;
      const kpi = (lab, t, v, b, signed) => `
        <div class="bp-kpi">
          <div class="bp-kpi-top"><span class="bp-kpi-label">${lab}</span><span class="bp-pill ${bandStatusClass(t, b?.pct)}">${bandStatusText(t, b?.pct)}</span></div>
          <div class="bp-kpi-val">${fmtN(v, signed)} <span style="font-size:13px;font-weight:600;color:#64748b">₹ Cr</span></div>
          <div class="bp-kpi-note">Typical range: ${fmtN(b?.p25, signed)} to ${fmtN(b?.p75, signed)}</div>
        </div>`;
      document.getElementById("bpFlowKpis").innerHTML = kpi("Call Flow", "ce", lat.ce, lat.ce_b) +
        kpi("Put Flow", "pe", lat.pe, lat.pe_b) + kpi("Net Flow (Puts − Calls)", "net", lat.net, lat.net_b, true);
      const fs = document.getElementById("bpFlowStrip");
      fs.className = "bp-strip";
      if (f.shift_date) {
        fs.classList.add(f.shift_state === "above" ? "bull" : f.shift_state === "below" ? "bear" : "warn");
        fs.innerHTML = `<strong>Cycle Status:</strong> <span>NIFTY moved outside its opening cycle range on <b>${dmy(f.shift_date)}</b> (${f.shift_dte} days to expiry).</span>`;
      } else {
        fs.innerHTML = `<strong>Cycle Status:</strong> <span>NIFTY remains inside its opening cycle range.</span>`;
      }
      document.getElementById("bpCeMeta").textContent = bandStatusText("ce", lat.ce_b?.pct);
      document.getElementById("bpPeMeta").textContent = bandStatusText("pe", lat.pe_b?.pct);
      document.getElementById("bpNetMeta").textContent = bandStatusText("net", lat.net_b?.pct);
      document.getElementById("bpFlowFoot").textContent = `${rows.length} trading days · Positioning context only, not a trading call.`;
      renderBandChart("bpChartCe", rows, "ce", "ce_b", { color: "#dc2626", label: "Call Flow", width: 540, height: 220, breakDate: f.shift_date });
      renderBandChart("bpChartPe", rows, "pe", "pe_b", { color: "#16a34a", label: "Put Flow", width: 540, height: 220, breakDate: f.shift_date });
      renderBandChart("bpChartNet", rows, "net", "net_b", { color: "#2563eb", label: "Net (Puts − Calls)", width: 1100, height: 235, signed: true, includeZero: true, showP10: true, breakDate: f.shift_date });
  
      const sig = document.getElementById("bpWallSignal"), st = STATE[L.state];
      sig.className = "bp-pill " + st[0]; sig.textContent = st[1];
      document.getElementById("bpWallSub").innerHTML = `As of <b>${dmy(L.as_of)}</b> · Futures: <b>${fmtN(L.fut)}</b> · ${L.days_left} days to expiry`;
      document.getElementById("bpBoxVal").textContent = `${fmtN(L.range_lo)} – ${fmtN(L.range_hi)}`;
      document.getElementById("bpBoxSub").textContent = `Opened ${dmy(L.range_from)} · Futures ${fmtN(L.range_fut)}`;
      document.getElementById("bpPeVal").textContent = `${fmtN(L.floor)} PE`;
      document.getElementById("bpPeSub").textContent = `Opening floor: ${fmtN(L.floor0)} PE`;
      document.getElementById("bpCeVal").textContent = `${fmtN(L.ceiling)} CE`;
      document.getElementById("bpCeSub").textContent = `Opening ceiling: ${fmtN(L.ceiling0)} CE`;
      const brkEl = document.getElementById("bpBreaks");
      brkEl.className = "bp-strip" + (L.broken.length ? " bear" : " bull");
      brkEl.innerHTML = L.broken.length
        ? `<strong>Broken Levels (${L.broken.length}):</strong> ` + L.broken.map(e => `<span class="bp-pill bear">${dm(e.date)}: ${fmtN(e.strike)} ${e.side.toUpperCase()}</span>`).join(" ")
        : `<strong>Broken Levels:</strong> <span>None broken so far this expiry.</span>`;
  
      const pts = [L.range_lo, L.range_hi, L.fut, L.floor, L.ceiling];
      const minP = Math.floor((Math.min(...pts) - 150) / 100) * 100;
      const maxP = Math.ceil((Math.max(...pts) + 150) / 100) * 100;
      const pct = p => Math.max(2, Math.min(98, ((p - minP) / ((maxP - minP) || 1)) * 100));
      const lad = document.getElementById("bpLadder");
      lad.innerHTML = `<div class="bp-axis"></div><div class="bp-band" style="left:${pct(L.range_lo)}%;width:${Math.max(1, pct(L.range_hi) - pct(L.range_lo))}%;"></div>`;
      // futures label on top, floor and ceiling below; when floor/ceiling sit within 7% of each other the
      // ceiling's label is pushed to the right of its dot so no two labels overlap (fix: 3 labels stacked)
      const near = Math.abs(pct(L.ceiling) - pct(L.floor)) < 7;
      [
        { p: L.floor, c: "#16a34a", l: `${fmtN(L.floor)} PE`, pos: "bot", dx: near ? -34 : 0 },
        { p: L.ceiling, c: "#dc2626", l: `${fmtN(L.ceiling)} CE`, pos: "bot", dx: near ? 34 : 0 },
        { p: L.fut, c: "#1d4ed8", l: `${fmtN(L.fut)} Fut`, pos: "top", dx: 0 },
      ].forEach(m => {
        const el = document.createElement("div");
        el.className = "bp-marker";
        el.style.left = pct(m.p) + "%";
        el.innerHTML = `<span class="tag ${m.pos}" style="color:${m.c};margin-left:${m.dx}px">${m.l}</span><div class="dot" style="background:${m.c}"></div>`;
        lad.appendChild(el);
      });
      document.getElementById("bpTicks").innerHTML = [minP, Math.round((minP + maxP) / 2), maxP].map(t => `<span>${fmtN(t)}</span>`).join("");
  
      const v = (s, k) => s ? (s.est && k === "in" ? "≈" : "") + s[k].toFixed(1) : "—";
      const n = s => s ? `<span class="${s.net >= 0 ? 'bp-pos' : 'bp-neg'}">${s.est ? "≈" : ""}${fmtCr(s.net)}</span>` : "—";
      document.getElementById("bpChainBody").innerHTML = L.chain.map(r => `
        <tr class="${r.atm ? 'atm' : ''}">
          <td class="c">${r.ce ? wallBadge(r.ce.st) : ""}</td>
          <td>${n(r.ce)}</td><td>${v(r.ce, "out")}</td><td>${v(r.ce, "in")}</td>
          <td class="c strike">${fmtN(r.strike)}${r.atm ? ' ★' : ''}</td>
          <td>${v(r.pe, "in")}</td><td>${v(r.pe, "out")}</td><td>${n(r.pe)}</td>
          <td class="c">${r.pe ? wallBadge(r.pe.st) : ""}</td>
        </tr>`).join("");
      let note = document.getElementById("bpChainNote");
      if (!note) { note = document.createElement("p"); note.id = "bpChainNote"; note.style.cssText = "color:#64748b;font-size:12px;margin:8px 2px 0;line-height:1.5"; chainWrap.appendChild(note); }
      note.innerHTML = L.chain.some(r => (r.ce && r.ce.est) || (r.pe && r.pe.est)) ? "≈ estimated" : "";
    }
  /* The index call / put DTE tables (owner 2026-12-24) live under "Show more" below NIFTY Option Flow. If this
     section has no data they go back to #fno-index-direction, so they never disappear with it. */
  function nvHome(inFlow) {
    var grid = document.getElementById('fno-idx-tables'), dest = inFlow ? document.getElementById('bpFlowTblWrap')
      : document.querySelector('#fno-index-direction .fno-stack');
    if (grid && dest && grid.parentNode !== dest) { if (inFlow) dest.appendChild(grid); else dest.insertBefore(grid, dest.firstChild); }
  }
  function renderNiftyViews(v) {
    var sec = document.getElementById('nifty-views');
    if (!sec) return;
    if (!v || !v.order || !v.order.length || !v.expiries) { nvHome(false); sec.hidden = true; return; }
    NV = v;
    const sel = document.getElementById("bpExpSelect");
    const keep = sel.value;
    sel.innerHTML = "";
    v.order.forEach(function (k, i) {
      const o = document.createElement("option");
      o.value = k; o.textContent = dmy(k) + (i === 0 ? " (Current)" : "");
      sel.appendChild(o);
    });
    if (keep && v.expiries[keep]) sel.value = keep;
    if (!nvBound) {
      nvBound = true;
      sel.addEventListener("change", function () { nvRender(sel.value); });
      const btn = document.getElementById("bpChainBtn");
      btn.addEventListener("click", function () {
        const open = chainWrap.classList.toggle("open");
        btn.textContent = open ? "Show less" : "Show more";
      });
      const tb = document.getElementById("bpFlowTblBtn"), tw = document.getElementById("bpFlowTblWrap");
      tb.addEventListener("click", function () {
        tw.hidden = !tw.hidden;
        tb.textContent = tw.hidden ? "Show more" : "Show less";
      });
    }
    nvHome(true);
    sec.hidden = false;
    try { nvRender(sel.value || v.order[0]); }
    catch (e) { nvHome(false); sec.hidden = true; throw e; }   /* the index tables never vanish with this section */
  }
  return renderNiftyViews;
  })();

  function update(data) {
    try { renderFno(data.fno_direction); } catch (e) {
      var s = document.getElementById('fno-index-direction'); if (s) { s.hidden = true; }
    }
    try { renderNiftyViews(data.nifty_views); } catch (e) {
      var nv = document.getElementById('nifty-views'); if (nv) { nv.hidden = true; }
    }
    try { renderFlows(data.fno_flows); } catch (e) {
      var fl = document.getElementById('fno-flows'); if (fl) { fl.hidden = true; }
    }
    var regime = data.regime || {}, breadth = regime.breadth || {};
    // The page-head `.asof` block ("Data as of <date> / Live Unified Intel snapshot") was REMOVED
    // 2026-09-01 on the owner's instruction. Its <p class="asof"> went from big_picture.html in the
    // same change: a writer kept without its element is a `querySelector` that silently returns
    // null forever, which is indistinguishable from working. The date still ships in the FOOTER
    // below, so it is relocated, not lost.
    /* AS-OF ON EVERY BLOCK (2026-12-26, DESIGN "Big Picture: no baked-in values"). The template carries no
       figure; each core block has an empty `[data-bp-asof]` stamp, filled here with the payload's date in the
       public DD-MM-YYYY format. A payload without a parseable `as_of` is NOT shown as current: the page says so. */
    var asOf = ddmmyyyy(data.as_of);
    Array.prototype.forEach.call(document.querySelectorAll('[data-bp-asof]'), function (el) {
      el.textContent = asOf ? '· as of ' + asOf : '· date not available';
    });
    var footerAsOf = document.getElementById('big-picture-asof');
    if (footerAsOf) footerAsOf.textContent = asOf ? 'Data as of ' + asOf : 'Data date not available';
    function filled(el, html) { if (el) { el.innerHTML = html; el.removeAttribute('data-bp-ph'); } }
    function momentumWord(v) {
      if (!isNum(v)) { return null; }
      return Number(v) > 0 ? 'Building' : Number(v) < 0 ? 'Fading' : 'Flat';
    }
    var name = document.querySelector('.regime-name');
    if (name && regime.name) {
      filled(name, esc(regime.name) + (regime.code ?
        ' <span class="status" style="background:var(--warn-bg);color:var(--warn)"><i></i>' +
        esc(regime.code) + (regime.hero ? ' · ' + esc(regime.hero) + ' conditions' : '') + '</span>' : ''));
    }
    /* The regime paragraph was template prose ("a mixed, basing regime ... near-term trend is up") that no code
       ever rewrote, so it contradicted the hydrated name beside it. Built from the same fields as the name. */
    var desc = document.getElementById('bp-regime-desc');
    if (desc && regime.name) {
      var mt = momentumWord(regime.sepa_momentum);
      desc.innerHTML = esc(regime.subtitle ? String(regime.subtitle) + ' ' : '') +
        (regime.major_trend ? 'The broad trend is ' + esc(String(regime.major_trend).toLowerCase()) : '') +
        (regime.major_trend && regime.minor_trend ? ' and the near-term trend is ' +
          esc(String(regime.minor_trend).toLowerCase().replace(/^uptrend$/, 'up').replace(/^downtrend$/, 'down')) : '') +
        (regime.major_trend ? (mt ? '; trend momentum is ' + mt.toLowerCase() : '') + '. ' : '') +
        'This is a context read—not a prediction or a trading call. <span class="bp-asof">' +
        (asOf ? '· as of ' + asOf : '· date not available') + '</span>';
    }
    var mini = document.querySelectorAll('.regime-meta .mini-stat b');
    if (mini.length >= 4) {
      if (isNum(regime.aggr)) { filled(mini[0], esc(regime.aggr) + ' / 5'); }
      if (regime.major_trend) { filled(mini[1], esc(regime.major_trend)); }
      if (regime.minor_trend) { filled(mini[2], esc(regime.minor_trend)); }
      if (momentumWord(regime.sepa_momentum)) { filled(mini[3], momentumWord(regime.sepa_momentum)); }
    }

    var grid = data.sector_grid || [];
    var stage2 = grid.reduce(function (t, r) { return t + (Number(r.stage2_buys) || 0); }, 0);
    var stage2Bull = grid.reduce(function (t, r) {
      return t + (r.trend === 'Bull' ? (Number(r.stage2_buys) || 0) : 0);
    }, 0);

    /* EVERY KPI, INCLUDING ITS NOTE. This used to set three .kpi-value cells and nothing else, so
       KPI 4 and all four .kpi-note lines kept the template's sample figures: the page showed "438
       Stage-2 buys" against a real 428, and a hydrated "62.9%" sat directly above its own
       un-hydrated note reading "20 of 35" (= 57.1%). It contradicted itself on one screen. A value
       and the note explaining it must come from the same payload, or neither should move. */
    var n = Number(breadth.n_indices) || 0;
    function countOf(p) { return (p == null || !n) ? null : Math.round(Number(p) * n); }
    var kpis = document.querySelectorAll('.kpis .kpi');
    function setKpi(i, value, noteHtml) {
      if (!kpis[i]) { return; }
      var v = kpis[i].querySelector('.kpi-value'), note = kpis[i].querySelector('.kpi-note');
      if (v) { v.textContent = value; if (value !== '—') { v.removeAttribute('data-bp-ph'); } }
      if (note && noteHtml != null) { note.innerHTML = noteHtml; }
    }
    var cBull = countOf(breadth.bull_pct);
    var cSide = countOf(breadth.sideways_pct);
    var cBear = countOf(breadth.bear_pct);
    setKpi(0, pct(breadth.bull_pct), cBull == null ? null :
      '<span class="up">' + cBull + ' of ' + n + '</span> · tracked indices in Bull');
    setKpi(1, pct(breadth.sideways_pct), cSide == null ? null :
      cSide + ' of ' + n + ' · range-bound structures');
    setKpi(2, pct(breadth.bear_pct), cBear == null ? null :
      '<span class="down">' + cBear + ' of ' + n + '</span> · tracked indices in Bear');
    /* The sample note read "378 aligned - with current regime". No field in the payload defines
       "aligned", so this states something the data actually supports rather than reproducing a
       number nobody can derive. */
    setKpi(3, grid.length ? String(stage2) : '—', !grid.length ? null :
      '<span class="up">' + stage2Bull + ' in Bull sectors</span> · of ' + stage2 + ' total');

    /* SECTOR LEADERSHIP - leaders and laggards from the grid, not five frozen rows. */
    var list = document.querySelector('.sector-list');
    if (list && grid.length) {
      var rating = function (r) { return r.score != null ? Number(r.score) : (Number(r.sepa_score) || 0); };
      var members = data.sector_stage2 || {};
      var hasMembers = Object.keys(members).length > 0;
      var byScore = grid.filter(function (r) { return !hasMembers || (members[r.sector] || []).length > 0; });
      var picked = byScore.slice(0, 5);
      var rowHtml = function (r) {
        var sc = rating(r), tone = toneOf(sc);
        var n = Number(r.stage2_buys) || 0;
        var rows = members[r.sector] || [];
        var open = rows.length > 0;
        return '<div class="sector' + (open ? ' sector-open' : '') + '"' + (open ?
          ' role="button" tabindex="0" data-sector="' + esc(r.sector) + '" data-n="' + n + '" title="Show ' + rows.length +
          ' Stage-2 stocks in ' + esc(r.sector) + '" style="cursor:pointer"' : '') + '><b>' + esc(r.sector) +
          (open ? ' <span aria-hidden="true" style="color:var(--mut);font-weight:400">›</span>' : '') +
          (sc >= 2 && Number(r.lead_weeks) > 0 ? '<span class="sector-weeks" style="display:block;font-weight:400;' +
          'font-size:var(--fs-xs,12px);color:var(--mut,#64748b);white-space:nowrap" title="' +
          r.lead_weeks + (r.lead_weeks_capped ? ' or more' : '') + ' weeks in a row at +2 or +3">' + r.lead_weeks + (r.lead_weeks_capped ? '+' : '') +
          (Number(r.lead_weeks) === 1 ? ' wk' : ' wks') + ' at +2/+3</span>' : '') +
          '</b><div class="track"><div class="fill' +
          (tone === 'good' ? '' : ' ' + tone) + '" style="width:' + barWidth(sc) +
          '"></div></div><span class="trend ' + tone + '">' + strength(sc) +
          ' · ' + n + '</span></div>';
      };
      var rest = byScore.filter(function (r) { return picked.indexOf(r) < 0; });
      var asof = (byScore.filter(function (r) { return r.score_asof; })[0] || {}).score_asof;
      var expanded = false;
      var draw = function () {
        var shown = expanded ? byScore : picked;
        list.innerHTML = (shown.length ? shown.map(rowHtml).join('') :
          '<p style="margin:0;color:var(--mut,#64748b)">No sectors to show this week.</p>') + (rest.length ?
          '<button type="button" class="sector-more" aria-expanded="' + expanded + '" style="margin-top:var(--sp-2,8px);' +
          'background:none;border:1px solid var(--line,#e5e7eb);border-radius:var(--r-pill,999px);padding:6px 14px;' +
          'cursor:pointer;font:inherit;font-size:var(--fs-sm,13px);color:inherit;justify-self:start">' +
          (expanded ? 'Show fewer' : 'Show all ' + byScore.length + ' sectors (+' + rest.length + ')') + '</button>' : '') +
          (ddmmyyyy(asof) ? '<p class="sector-note" style="margin:var(--sp-2,8px) 0 0;color:var(--mut,#64748b);font-size:var(--fs-xs,12px)">' +
          'Rating updated weekly (week of ' + ddmmyyyy(asof) + ').</p>' : '');
        var more = list.querySelector('.sector-more');
        if (more) { more.addEventListener('click', function () { expanded = !expanded; draw();
          var m2 = list.querySelector('.sector-more'); if (m2) { m2.focus(); } }); }
      };
      draw();
      bindSectorPopup(list, members);
      list.__members = members;
    }

    var bodies = document.querySelectorAll('.panel table tbody');
    /* BROADER INDICES (tbody 0). */
    if (bodies[0] && (data.broader_strip || []).length) {
      bodies[0].innerHTML = data.broader_strip.map(function (r) {
        return '<tr><td>' + esc(r.index) + '</td><td><span class="badge ' + badgeOf(r.trend) + '">' +
          esc(r.trend) + '</span></td><td>' + esc(r.minor) + '</td><td>' + strength(r.sepa) + '</td></tr>';
      }).join('');
    }
    /* RISK MONITOR (tbody 1). `fired` arrives as a real bool for most rows but as the STRING
       "True" for at least one, and every non-empty string is truthy - so a future "False" would
       have rendered as Triggered. Compare against the values explicitly. */
    /* Rows are BUILT from the payload (2026-12-26). They used to be written into the template's five sample rows
       by position, so a short or missing `risk_off` left sample states ("Triggered") on the page undated. */
    if (bodies[1] && (data.risk_off || []).length) {
      bodies[1].innerHTML = data.risk_off.filter(function (row) { return row && row.name; }).map(function (row) {
        var fired = row.fired === true || row.fired === 'True' || row.fired === 'true' || row.fired === 1;
        return '<tr><td>' + esc(row.name) + '</td><td><span class="badge ' + (fired ? 'warn' : 'good') + '">' +
          (fired ? 'Triggered' : 'Clear') + '</span></td></tr>';
      }).join('');
    }
    /* RECENT REGIME CHANGES (tbody 2), newest first. The samples were three weeks stale and one
       was misdated, because nothing ever rewrote them. */
    if (bodies[2] && Array.isArray(data.change_log)) {
      var chg = data.change_log.slice().sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      }).slice(0, 4);
      bodies[2].innerHTML = !chg.length ? '<tr class="bp-ph-row"><td colspan="3">No regime changes in this snapshot.</td></tr>' :
        chg.map(function (r) {
        var worse = r.to === 'Bear' || (r.from === 'Bull' && r.to !== 'Bull');
        return '<tr><td>' + esc(r.index) + '</td><td>' + (ddmmyyyy(r.date) || '—') +
          '</td><td><span class="badge ' + (worse ? 'warn' : 'good') + '">' +
          esc(r.from) + ' → ' + esc(r.to) + '</span></td></tr>';
      }).join('');
    }

    /* CURRENT MARKET READ - the prose repeated the two headline numbers, so it was a third place
       for them to be wrong. */
    /* Find the box BY ITS TITLE. `querySelector('.insight b')` took the FIRST insight box on the page
       ("How to read Big Picture"), failed the title test and returned, so the live page showed the
       template's sample prose ("438 Stage-2 BUY candidates") for good (found 2026-12-14). */
    var readTitle = null, insightTitles = document.querySelectorAll('.insight b');
    for (var ri = 0; ri < insightTitles.length; ri++) {
      if (insightTitles[ri].textContent.indexOf('Current market read') === 0) { readTitle = insightTitles[ri]; break; }
    }
    if (readTitle && readTitle.parentNode && regime.code && breadth.bull_pct != null && regime.major_trend &&
        grid.length && momentumWord(regime.sepa_momentum)) {
      readTitle.parentNode.innerHTML = '<b>Current market read</b>Market is ' +
        esc(String(regime.hero || '').toUpperCase()) + ' (' + esc(label(regime.code)) +
        '). Breadth is ' + pct(breadth.bull_pct) + ' and ' + stage2 +
        ' stocks are in an uptrend phase, while the broad trend is ' +
        esc(String(regime.major_trend || '').toLowerCase()) + ' and momentum is ' +
        (Number(regime.sepa_momentum) > 0 ? 'building' : Number(regime.sepa_momentum) < 0 ? 'fading' : 'flat') +
        '. The page surfaces this alignment and divergence so visitors can form their own view.';
    }
  }
  /* LOAD STATE (2026-12-26). The template holds placeholders only (`[data-bp-ph]`): "—" for a value, "Loading…"
     for a row or list. `settle(true)` runs after a successful `update()`: a placeholder still standing means the
     payload lacked that field, and it says so. `settle(false)` is the failure state: no payload, an unreadable one,
     or an `update()` that threw; every remaining placeholder reads "Data unavailable" and #bp-status explains.
     The old catch was an empty function, which is what let the template's August sample stand as if current. */
  var settled = false, started = false;
  function settle(ok) {
    var status = document.getElementById('bp-status');
    Array.prototype.forEach.call(document.querySelectorAll('[data-bp-ph="row"]'), function (el) {
      el.textContent = ok ? 'Not available in this snapshot.' : 'Data unavailable.';
    });
    if (status) {
      status.hidden = !!ok;
      status.className = ok ? 'bp-status' : 'bp-status warn';
      status.textContent = ok ? '' : started ?
        'Part of the latest market snapshot could not be shown. Figures shown carry their as-of date; the rest are unavailable.' :
        'The latest market snapshot could not be loaded, so no figures are shown. Please try again later.';
    }
    var foot = document.getElementById('big-picture-asof');
    if (foot && !ok && !started) { foot.textContent = 'Market data unavailable'; }
    if (ok) { settled = true; }
  }
  var slowTimer = setTimeout(function () { if (!settled) { settle(false); } }, 30000);
  (function(){
    /* Prefer the published payload; fall back to scraping the old screens page.
       The scrape is why `screens/index.html` (a 546 KB copy of the dashboard) could not be retired:
       this page depended on it. `publish._export_public` now writes the SAME public-sanitised
       payload to data/intel.json, so the fetch below is the primary path and the scrape is only a
       bridge for a cached page. Remove the fallback once no built page carries `intel-data`. */
    return fetch('../data/intel.json').then(function(r){
      if(!r.ok) throw new Error('no intel.json');
      return r.text().then(function(t){ return {ok:true, text:function(){return Promise.resolve(
        '<script id="intel-data" type="application/json">'+t+'<\/script>');}}; });
    }).catch(function(){ return fetch('../screens/index.html'); });
  })().then(function (r) {
    if (!r.ok) throw new Error('Could not load the current market snapshot');
    return r.text();
  }).then(function (html) {
    var match = html.match(/<script id="intel-data" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) { throw new Error('No market snapshot in the response'); }
    var data = JSON.parse(match[1]);
    if (!data || typeof data !== 'object' || !ddmmyyyy(data.as_of)) { throw new Error('Snapshot has no as-of date'); }
    started = true;
    update(data);
    clearTimeout(slowTimer);
    settle(true);
  }).catch(function () { clearTimeout(slowTimer); settle(false); });
}());
